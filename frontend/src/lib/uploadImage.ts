import imageCompression from 'browser-image-compression';
import { supabase } from './supabase';

export async function compressAndUploadImage(file: File): Promise<string> {
  const compressed = await imageCompression(file, {
    maxSizeMB: 0.15, // ~150KB max to stay within 1GB free Supabase Storage
    maxWidthOrHeight: 1280,
    useWebWorker: true,
    fileType: 'image/webp',
  });

  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;

  const { data, error } = await supabase.storage
    .from('media')
    .upload(fileName, compressed, { contentType: 'image/webp' });

  if (error) {
    throw new Error(error.message);
  }

  const { data: publicUrlData } = supabase.storage
    .from('media')
    .getPublicUrl(data.path);

  return publicUrlData.publicUrl;
}
