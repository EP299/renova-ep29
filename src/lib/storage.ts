import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let cliente: S3Client | null = null;

function s3(): S3Client {
  if (!cliente) {
    const { BUCKET_ENDPOINT, BUCKET_REGION, BUCKET_ACCESS_KEY_ID, BUCKET_SECRET_ACCESS_KEY, BUCKET_URL_STYLE } = process.env;
    if (!BUCKET_ENDPOINT || !BUCKET_ACCESS_KEY_ID || !BUCKET_SECRET_ACCESS_KEY) throw new Error("Almacenamiento no configurado.");
    cliente = new S3Client({
      endpoint: BUCKET_ENDPOINT,
      region: BUCKET_REGION || "auto",
      credentials: { accessKeyId: BUCKET_ACCESS_KEY_ID, secretAccessKey: BUCKET_SECRET_ACCESS_KEY },
      forcePathStyle: BUCKET_URL_STYLE === "path", // por defecto: virtual-hosted (Railway)
    });
  }
  return cliente;
}

function bucket(): string {
  const b = process.env.BUCKET_NAME;
  if (!b) throw new Error("Almacenamiento no configurado.");
  return b;
}

/** Sube los bytes ya validados. El bucket es privado: solo se accede con URL firmada. */
export async function subirObjeto(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: bytes, ContentType: contentType }));
}

/** URL de lectura firmada, válida 10 minutos. */
export async function urlLectura(key: string): Promise<string> {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn: 600 });
}
