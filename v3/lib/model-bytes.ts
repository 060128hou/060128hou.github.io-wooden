export async function readModelBytes(response: Response): Promise<ArrayBuffer> {
  const bytes = await response.arrayBuffer();
  const header = new Uint8Array(bytes);
  if (header[0] !== 0x1f || header[1] !== 0x8b) return bytes;

  if (typeof DecompressionStream === 'function') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }

  const { gunzipSync } = await import('three/addons/libs/fflate.module.js');
  return new Uint8Array(gunzipSync(header)).buffer;
}
