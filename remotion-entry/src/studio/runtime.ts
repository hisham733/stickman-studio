import { BackdropRegistry, registerBuiltInBackdrops } from "./backdrops";
import { CharacterRegistry, ExpressionRegistry, MotionRegistry, PoseRegistry } from "./characterRegistries";
import { registerBuiltInExpressions } from "./characterExpressions";
import { registerBuiltInMotions } from "./characterMotions";
import { registerBuiltInPoses } from "./characterPoses";
import { registerBuiltInCharacters } from "./characterPresets";
import { PropRegistry, registerBuiltInProps } from "./props";
import { registerBuiltInShotTemplates } from "./shotTemplates";
import { ShotTemplateRegistry } from "./templateRegistry";

export type StudioRuntime = {
  readonly characters: CharacterRegistry;
  readonly poses: PoseRegistry;
  readonly expressions: ExpressionRegistry;
  readonly motions: MotionRegistry;
  readonly props: PropRegistry;
  readonly backdrops: BackdropRegistry;
  readonly templates: ShotTemplateRegistry;
};

export const createStudioRuntime = (): StudioRuntime => {
  const characters = new CharacterRegistry();
  const poses = new PoseRegistry();
  const expressions = new ExpressionRegistry();
  const motions = new MotionRegistry();
  const props = new PropRegistry();
  const backdrops = new BackdropRegistry();
  const templates = new ShotTemplateRegistry();

  registerBuiltInCharacters(characters);
  registerBuiltInPoses(poses);
  registerBuiltInExpressions(expressions);
  registerBuiltInMotions(motions);
  registerBuiltInProps(props);
  registerBuiltInBackdrops(backdrops);
  registerBuiltInShotTemplates(templates);

  return { characters, poses, expressions, motions, props, backdrops, templates };
};

export const defaultStudioRuntime: StudioRuntime = createStudioRuntime();
