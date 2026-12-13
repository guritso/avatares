import { prints } from './print';
import './contact.css';

export function frameNumber(index: number) {
  return String(index + 1).padStart(2, '0');
}

export function ContactSheet({
  frame,
  disabled,
  choose,
  retry,
}: {
  frame?: number;
  disabled?: boolean;
  choose: (index: number) => void;
  retry?: () => void;
}) {
  if (retry) {
    return (
      <div className="negatives">
        <button className="col-span-full underline" onClick={retry}>
          Retry loading prints
        </button>
      </div>
    );
  }
  return (
    <div className="negatives">
      {prints.map((name, index) => (
        <button
          key={name}
          title={name}
          aria-label={name}
          aria-pressed={index === frame}
          disabled={disabled}
          onClick={() => choose(index)}
        >
          <span className={'print print-' + index} />
          <span className="film-code">{frameNumber(index)}</span>
        </button>
      ))}
    </div>
  );
}
