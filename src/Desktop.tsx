import { useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import App from "./App";
import { preference } from "./lib/utils/appearance";

export default function Desktop() {
  const [reduce, set] = useState(preference("motion") === "Reduced");
  useEffect(() => {
    const apply = () => set(preference("motion") === "Reduced");
    window.addEventListener("appearance", apply);
    return () => window.removeEventListener("appearance", apply);
  }, []);
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <App />
    </MotionConfig>
  );
}
