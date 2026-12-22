export default function Welcome() {
  return (
    <div className="mb-6 text-center [@media(max-height:600px)]:mb-3">
      <img
        alt=""
        className="mx-auto mb-3 w-72 max-w-full max-h-[24dvh] object-contain [@media(max-height:600px)]:max-h-20"
        src="/camp.png"
      />
      <h1 className="font-display text-3xl font-medium tracking-tight text-balance lg:text-4xl">
        What’s on your mind?
      </h1>
    </div>
  );
}
