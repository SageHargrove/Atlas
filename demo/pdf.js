/* the real reader, with its worker in the page: a page opened from anywhere can't start one of its own */
export const extractPdfText = async (buffer, o) => { await import("../node_modules/pdfjs-dist/build/pdf.worker.min.mjs"); return (await import("../client/rules/pdfText.js?real")).extractPdfText(buffer, o); };
export const toBase64 = () => { throw new Error("That part only works in the real app."); };
