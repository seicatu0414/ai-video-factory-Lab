import type { StorybookScene } from "../../../domain/storybook";
import type { SceneDef } from "../StorybookView";
import { AI } from "./ai";
import { CRASH } from "./crash";
import { MINSKY } from "./minsky";
import { OPENING } from "./opening";
import { SHORTS } from "./shorts";
import { TOWN } from "./town";

export const SCENES = { ...OPENING, ...MINSKY, ...TOWN, ...CRASH, ...AI, ...SHORTS } as Record<StorybookScene, SceneDef>;
