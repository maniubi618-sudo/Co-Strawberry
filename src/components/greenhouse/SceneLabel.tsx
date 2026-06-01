import { cx } from '../../utils/format';

export type SceneLabelTone = 'normal' | 'warning' | 'alarm';

export function SceneLabel({
  tone = 'normal',
  title,
  lines,
  className
}: {
  tone?: SceneLabelTone;
  title: string;
  lines?: Array<string | null | undefined>;
  className?: string;
}) {
  const toneClass =
    tone === 'alarm' ? 'scene-label alarm' : tone === 'warning' ? 'scene-label warning' : 'scene-label';

  return (
    <div className={cx(toneClass, className)}>
      <div className="scene-label__title">{title}</div>
      {lines?.filter(Boolean).map((line) => (
        <div key={line} className="scene-label__line">
          {line}
        </div>
      ))}
    </div>
  );
}

