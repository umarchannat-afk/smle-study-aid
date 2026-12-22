/**
 * A server reads a lecture's working files (finished AI steps, slide pictures) from disk whenever it needs them, so
 * nothing happens here. The open edition replaces this file: a browser database can only be read ahead of time.
 */
export async function hydrate(_dir: string): Promise<void> {}
/** Called when the work on this lecture is over and its working files may leave the memory. */
export function dehydrate(_dir: string): void {}
