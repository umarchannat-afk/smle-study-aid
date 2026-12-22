const SOURCE_TYPES = /\.(pdf|pptx?|docx?|png|jpe?g|webp)$/i;
const IMAGE_DATA = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
/** File type checks for the browser-extracted upload (the original file never reaches the server). */
export function uploadProblem(x: { sourceFile: string; images?: Record<string, string> }): string | null {
  if (!SOURCE_TYPES.test(x.sourceFile.trim())) return "Unsupported file type. Upload a PDF, PowerPoint, Word document or image.";
  const imgs = Object.entries(x.images ?? {});
  if (imgs.length > 400) return "Too many slide images in one lecture (400 maximum).";
  for (const [k, v] of imgs) if (!/^\d{1,4}$/.test(k) || !IMAGE_DATA.test(v)) return "Slide images must be PNG, JPEG or WebP.";
  return null;
}

