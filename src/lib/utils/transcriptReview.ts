// One explicit decision per transcript. A late click cannot approve the next take.
export function transcriptReview(text: string) {
  let settle!: (value?: string) => void;
  const result = new Promise<string | undefined>((resolve) => {
    settle = resolve;
  });
  return {
    text,
    result,
    accept: (value: string) => {
      if (value.trim()) settle(value.trim());
    },
    discard: () => settle(),
  };
}
export type TranscriptReview = ReturnType<typeof transcriptReview>;
