export default function Welcome() {
  return (
    <div className="mb-7 text-center">
      <img
        alt=""
        className="mx-auto mb-4 w-72 max-w-full max-h-[24dvh] object-contain [@media(max-height:600px)]:max-h-24"
        src="/camp.png"
      />
      <h1 className="font-display text-3xl font-medium tracking-tight text-balance lg:text-4xl">
        What’s on your mind?
      </h1>
      <p className="mt-2 text-sm text-muted">
        Ask for a cave map with music and dripping water. Review the steps
        before generating, or use /help to find a feature.
      </p>
    </div>
  );
}
