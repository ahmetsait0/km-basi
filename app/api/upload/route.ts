import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/auth";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // İstemci < 1 MB sıkıştırır, sunucu <= 2 MB doğrular
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAuth();

    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        {
          error:
            "BLOB_READ_WRITE_TOKEN ortam değişkeni tanımlı değil. Lütfen Vercel Blob yapılandırmasını kontrol edin.",
        },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Yüklenecek fiş dosyası bulunamadı." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Fiş görseli 2 MB boyut sınırını aşıyor." },
        { status: 400 }
      );
    }

    const mimeType = (file.type || "image/jpeg").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: "Yalnızca JPEG, PNG veya WebP fiş görselleri yüklenebilir." },
        { status: 400 }
      );
    }

    const pathname = `receipts/${auth.userId}/${Date.now()}.jpg`;
    const bodyBuffer = Buffer.from(await file.arrayBuffer());

    // Private Blob store destekli; eğer store public olarak oluşturulduysa şeffaf fallback yapar
    let blob;
    try {
      blob = await put(pathname, bodyBuffer, {
        access: "private",
        addRandomSuffix: true,
        contentType: mimeType,
      });
    } catch (privateErr) {
      const msg =
        privateErr instanceof Error ? privateErr.message.toLowerCase() : "";
      if (msg.includes("public") || msg.includes("access")) {
        blob = await put(pathname, bodyBuffer, {
          access: "public",
          addRandomSuffix: true,
          contentType: mimeType,
        });
      } else {
        throw privateErr;
      }
    }

    return NextResponse.json(
      {
        url: blob.url,
        pathname: blob.pathname,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
