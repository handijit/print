/** Bytes per `String.fromCharCode` call, well below the engine's argument limit. */
const CHUNK = 0x8000;

/**
 * An HTML document as a `data:` URL a window can load without touching the disk, the HTML
 * encoded as UTF-8 and base64.
 */
const htmlDataUrl = (html: string): string => {
  const bytes = new TextEncoder().encode(html);
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:text/html;charset=utf-8;base64,${btoa(binary)}`;
};

export { htmlDataUrl };
