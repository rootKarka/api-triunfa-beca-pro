// Integración con Cloudinary por "subida firmada":
//   1. El panel pide una firma a la API (la API nunca expone el API secret).
//   2. El navegador sube la foto DIRECTO a Cloudinary con esa firma (no pasa por Render).
//   3. El panel guarda en la API solo la URL resultante.
// Firma: SHA-1 de los parámetros ordenados alfabéticamente + API secret.
// Docs: https://cloudinary.com/documentation/authentication_signatures
import { createHash } from 'node:crypto';
import { env } from '../../config/env.js';

export const ROOT_FOLDER = 'triunfa-beca';
const SIGNATURE_TTL_SECONDS = 3600; // Cloudinary acepta firmas de hasta 1 hora de antigüedad

export function isCloudinaryConfigured() {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

function sign(params) {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(toSign + env.CLOUDINARY_API_SECRET).digest('hex');
}

export function createUploadSignature(subfolder) {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `${ROOT_FOLDER}/${subfolder}`;
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    apiKey: env.CLOUDINARY_API_KEY,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    timestamp,
    folder,
    signature: sign({ folder, timestamp }),
    expiresAt: new Date((timestamp + SIGNATURE_TTL_SECONDS) * 1000).toISOString(),
  };
}

export async function deleteImage(publicId) {
  const timestamp = Math.floor(Date.now() / 1000);
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: env.CLOUDINARY_API_KEY,
    signature: sign({ public_id: publicId, timestamp }),
  });
  const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok && data.result === 'ok', result: data.result ?? `HTTP ${response.status}` };
}
