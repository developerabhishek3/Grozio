import { DWAARTAK_INSTAGRAM_HANDLE, DWAARTAK_INSTAGRAM_URL } from "@/lib/instagram";

export function InstagramLinkedText({ text }: { text: string }) {
  const index = text.indexOf(DWAARTAK_INSTAGRAM_HANDLE);
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <a
        href={DWAARTAK_INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-bold underline underline-offset-2"
      >
        {DWAARTAK_INSTAGRAM_HANDLE}
      </a>
      {text.slice(index + DWAARTAK_INSTAGRAM_HANDLE.length)}
    </>
  );
}
