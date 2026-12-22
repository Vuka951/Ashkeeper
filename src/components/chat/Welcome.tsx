import Hearth, { type Activity } from "../shared/Hearth";
export default function Welcome({ activity }: { activity: Activity }) {
  return (
    <div className="mb-6 text-center [@media(max-height:600px)]:mb-3">
      <Hearth activity={activity} />
      <h1 className="font-display text-3xl font-medium tracking-tight text-balance lg:text-4xl">
        What’s on your mind?
      </h1>
    </div>
  );
}
