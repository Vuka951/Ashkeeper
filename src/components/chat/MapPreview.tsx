import { useEffect, useRef, useState } from "react";
import { renderMap } from "../canvas/mapRender";
import type { MapRecipe } from "../../lib/utils/maps";
import { BUTTON } from "../../lib/constants/styles";
import MapAction from "./MapAction";
export function MapPreview({
  recipe,
  save,
  project,
}: {
  recipe: MapRecipe;
  save: (m: MapRecipe) => void;
  project?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, show] = useState(false),
    [edit, open] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      show(entry.isIntersecting),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="w-full max-w-sm">
      <div className="aspect-square">
        {visible && <Preview recipe={recipe} />}
      </div>
      <button
        className={BUTTON + " text-ember min-h-control"}
        onClick={() => open(true)}
      >
        Open map and export
      </button>
      {edit && (
        <MapAction
          initial={recipe}
          close={() => open(false)}
          project={project}
          done={(m) => {
            if (JSON.stringify(recipe) !== JSON.stringify(m)) save(m);
            open(false);
          }}
        />
      )}
    </div>
  );
}
function Preview({ recipe }: { recipe: MapRecipe }) {
  const [png] = useState(() => renderMap(recipe, "player", 384).toDataURL());
  return (
    <img
      alt={recipe.theme + " · " + recipe.layout}
      className="w-full rounded-lg"
      src={png}
    />
  );
}
