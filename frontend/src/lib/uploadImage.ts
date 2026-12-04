import imageCompression from 'browser-image-compression';
import { supabase } from './supabase';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_RAW_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression guard

export async function compressAndUploadImage(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP image.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('Image is too large (maximum 15 MB before compression).');
  }

  const { data: userData, error: authError } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (authError || !userId) {
    throw new Error('Please sign in before uploading a photo.');
  }

  const compressed = await imageCompression(file, {
    maxSizeMB: 0.15, // ~150KB target to stay within free Supabase Storage limits
    maxWidthOrHeight: 1280,
    useWebWorker: true,
    fileType: 'image/webp',
  });

  if (compressed.size > 1024 * 1024) {
    throw new Error('Compressed image still exceeds the 1 MB limit. Try a smaller photo.');
  }

  // Scoped under `<userId>/` to satisfy Storage RLS ownership policy
  const objectPath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;

  const { data, error } = await supabase.storage
    .from('media')
    .upload(objectPath, compressed, { contentType: 'image/webp', upsert: false });

  if (error) {
    throw new Error(error.message);
  }

  const { data: publicUrlData } = supabase.storage
    .from('media')
    .getPublicUrl(data.path);

  return publicUrlData.publicUrl;
}
