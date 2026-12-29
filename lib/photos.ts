// Page-facing photo paths. Blobs are private, so pages load them through the /api/photos routes, never by blob URL.
// `v` is a short hash of the stored URL: a new upload gets a new URL, so a cached old photo isn't shown.

const version = (url: string) => {
  let h = 0;
  for (const ch of url) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
};

export const requestPhotoSrc = (requestId: string, photoUrl: string | null | undefined) =>
  photoUrl ? `/api/photos/requests/${requestId}?v=${version(photoUrl)}` : null;

export const avatarSrc = (userId: string, image: string | null | undefined) =>
  image ? `/api/photos/avatars/${userId}?v=${version(image)}` : null;
