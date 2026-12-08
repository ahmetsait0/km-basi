import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";
import { normalizeFuelType } from "@/lib/db";
import { toIstanbulDateTimeParts } from "@/lib/format";
import type { OcrResult } from "@/lib/types";

const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const SYSTEM_INSTRUCTION = `Sen Türkiye'deki akaryakıt istasyonlarına ait yazar kasa / ÖKC / pompa fişlerini okuyan uzman bir OCR sistemisin.
Görevin verilen akaryakıt fişi fotoğrafındaki alanları en yüksek doğrulukla okuyup kesin JSON şemasına göre döndürmektir.

Özel kurallar:
1. İstasyon markasını temiz, okunabilir kısa ad olarak yaz (ör. "Opet", "Shell", "Petrol Ofisi", "BP", "TP", "Aytemiz", "TotalEnergies", "Lukoil", "Kadoil", "Alpet", "GO", "Sunpet", "Moil"). Şube veya ünvan bilgisi varsa marka + kısa il/ilçe eklenebilir (örn: "Opet", "Shell Turcas").
2. Türkiye fişlerinde ondalık ayırıcı çoğunlukla virgüldür (örn: 42,85 LT, 45,12 TL, 1.933,39 TL). Sayısal JSON alanlarını (liters, unitPrice, totalAmount) standart ondalık sayı (noktalı float) olarak döndür.
3. Tarih formatı kesinlikle YYYY-MM-DD, saat formatı HH:MM (24 saat) olmalıdır. Fişteki GG.AA.YYYY veya GG/AA/YYYY tarihini dönüştür. Okunamıyorsa boş string dön.
4. Yakıt tipini mutlaka şu 4 değerden birine eşle:
   - "Motorin" (Motorin, Eurodiesel, V/Max Diesel, UltraForce Motorin, Prodiesel, Dizel, Mazot)
   - "Benzin" (Kurşunsuz 95, V-Power Benzin, UltraForce 95, 95 Oktan)
   - "LPG" (Otogaz, LPG, Aygaz, Mogaz, PO/gaz, İpragaz)
   - "Diğer" (yukarıdakilerden biri değilse veya okunamıyorsa)
5. Termal fişlerde solukluk, kırışıklık veya parlama varsa liters * unitPrice ≈ totalAmount matematiksel tutarlılığını çapraz kontrol ederek olası rakam karışıklıklarını (örn: 3/8, 5/6, 0/8) düzelt.
6. Fiş no (FİŞ NO, BELGE NO, Z NO/FİŞ NO) okunabiliyorsa receiptNo alanına yaz, yoksa boş string döndür.
7. confidence alanını okuma netliğine göre 0 ile 1 arasında gerçekçi bir güven skoru olarak ver.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    stationName: {
      type: Type.STRING,
      description: "Akaryakıt istasyonu adı (örn. Opet, Shell, Petrol Ofisi)",
    },
    date: {
      type: Type.STRING,
      description: "Fiş tarihi YYYY-MM-DD formatında",
    },
    time: {
      type: Type.STRING,
      description: "Fiş saati HH:MM formatında",
    },
    fuelType: {
      type: Type.STRING,
      enum: ["Motorin", "Benzin", "LPG", "Diğer"],
      description: "Yakıt tipi",
    },
    liters: {
      type: Type.NUMBER,
      description: "Alınan yakıt miktarı (litre)",
    },
    unitPrice: {
      type: Type.NUMBER,
      description: "Litre birim fiyatı (TL)",
    },
    totalAmount: {
      type: Type.NUMBER,
      description: "Toplam ödenen tutar (TL)",
    },
    receiptNo: {
      type: Type.STRING,
      description: "Fiş veya belge numarası",
    },
    confidence: {
      type: Type.NUMBER,
      description: "0 ile 1 arası genel okuma güven skoru",
    },
  },
  required: [
    "stationName",
    "date",
    "time",
    "fuelType",
    "liters",
    "unitPrice",
    "totalAmount",
    "receiptNo",
    "confidence",
  ],
};

function sanitizeNumber(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

export async function POST(request: Request) {
  try {
    // Yalnızca kimliği doğrulanmış aktif kullanıcılar Gemini kotasını kullanabilir
    await requireAuth();

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY ortam değişkeni tanımlı değil. Lütfen Vercel ayarlarını kontrol edin.",
        },
        { status: 500 }
      );
    }

    let base64Data = "";
    let mimeType = "image/jpeg";

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Analiz edilecek fiş fotoğrafı bulunamadı." },
          { status: 400 }
        );
      }
      if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Görsel boyutu 2,5 MB sınırını aşıyor." },
          { status: 400 }
        );
      }
      mimeType = file.type || "image/jpeg";
      if (!ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
        return NextResponse.json(
          { error: "Yalnızca JPEG, PNG veya WebP görselleri desteklenir." },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      base64Data = buffer.toString("base64");
    } else {
      const body = (await request.json().catch(() => ({}))) as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };
      if (typeof body.imageBase64 !== "string" || body.imageBase64.length === 0) {
        return NextResponse.json(
          { error: "Analiz edilecek görsel verisi eksik." },
          { status: 400 }
        );
      }
      base64Data = body.imageBase64.replace(/^data:image\/[a-z+]+;base64,/i, "");
      if (Buffer.byteLength(base64Data, "base64") > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Görsel boyutu 2,5 MB sınırını aşıyor." },
          { status: 400 }
        );
      }
      if (typeof body.mimeType === "string" && ALLOWED_MIME_TYPES.has(body.mimeType.toLowerCase())) {
        mimeType = body.mimeType.toLowerCase();
      }
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: "Bu Türkiye akaryakıt fişindeki istasyon adı, tarih, saat, yakıt tipi, litre, birim fiyat, toplam tutar, fiş no ve güven skorunu çıkar.",
            },
          ],
        },
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "Yapay zeka fişten okunabilir bir yanıt üretemedi." },
        { status: 502 }
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "OCR çıktısı JSON olarak ayrıştırılamadı." },
        { status: 502 }
      );
    }

    const fallbackNow = toIstanbulDateTimeParts(new Date().toISOString());
    const rawDate = typeof parsed.date === "string" ? parsed.date.trim() : "";
    const rawTime = typeof parsed.time === "string" ? parsed.time.trim() : "";

    const rawConfidence = Number(parsed.confidence);
    const confidence = Number.isFinite(rawConfidence)
      ? Math.max(0, Math.min(1, Math.round(rawConfidence * 100) / 100))
      : 0.5;

    const result: OcrResult = {
      stationName:
        typeof parsed.stationName === "string"
          ? parsed.stationName.trim().slice(0, 100)
          : "",
      date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackNow.date,
      time: /^\d{2}:\d{2}$/.test(rawTime) ? rawTime : fallbackNow.time,
      fuelType: normalizeFuelType(parsed.fuelType),
      liters: sanitizeNumber(parsed.liters),
      unitPrice: sanitizeNumber(parsed.unitPrice),
      totalAmount: sanitizeNumber(parsed.totalAmount),
      receiptNo:
        typeof parsed.receiptNo === "string"
          ? parsed.receiptNo.trim().slice(0, 80)
          : "",
      confidence,
    };

    return NextResponse.json({ result }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
