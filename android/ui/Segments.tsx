import { icon, Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text, type TextStyle } from './Text';

/** A few things to choose one from, side by side (SingleChoiceSegmentedButtonRow). */
export function Segments<T extends string>({ all, chosen, onChoose, of = 'label-medium' }: { all: readonly (readonly [id: T, label: string])[]; chosen: T; onChoose: (id: T) => void; of?: TextStyle }) {
  return (
    <div className="segments" role="radiogroup">
      {all.map(([id, label]) => (
        <Pressable key={id} className="segment" role="radio" aria-checked={id === chosen} onClick={() => onChoose(id)}>
          <span className="segment-face">
            <span className="segment-check"><Icon name={icon('Check')} size={18} /></span>
            <Text of={of}>{label}</Text>
          </span>
        </Pressable>
      ))}
    </div>
  );
}
