export interface SourcePage {
  doc: string;
  page: string;
  text: string;
}
export interface InputFile {
  name: string;
  bytes: Uint8Array;
}
export interface ReadFile {
  name: string;
  status: "read" | "scanned" | "unreadable";
  pages: SourcePage[];
  scannedPages: number[];
  note?: string;
}
