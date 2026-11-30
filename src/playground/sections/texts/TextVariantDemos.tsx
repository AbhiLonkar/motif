import { useState } from "react";
import { Shuffle } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  BlurInText,
  GradientText,
  HighlightText,
  NumberTickerText,
  RotatingWordsText,
  SCRAMBLE_CHARSET,
  ScrambleText,
  SplitRevealText,
  TypewriterText,
  type HighlightTextVariant,
} from "@/registry/ui/text";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { TextFrame } from "./TextFrame";
import { useTextDemo, variantMeta, type TextPreset } from "./shared";

const HEADING = "text-center text-3xl font-semibold tracking-tight text-foreground sm:text-4xl";

/* Split reveal --------------------------------------------------------------------------------- */

type SplitMode = "words" | "chars";
const splitModeOptions: readonly SegmentedOption<SplitMode>[] = [
  { value: "words", label: "words" },
  { value: "chars", label: "chars" },
];

export function SplitRevealDemo() {
  const meta = variantMeta("split-reveal");
  const demo = useTextDemo("Ship interfaces that feel alive", "inView");
  const [mode, setMode] = useState<SplitMode>("words");
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      options={
        <Segmented label="mode" value={mode} options={splitModeOptions} onChange={setMode} />
      }
      customize={
        <SplitRevealText
          as="p"
          mode="chars"
          text="Every word, its own colour"
          className="text-2xl font-semibold"
          classNames={{ word: "text-primary even:text-foreground" }}
        />
      }
      customizeLabel='as="p" mode="chars" classNames={{ word: "text-primary …" }}'
    >
      <SplitRevealText
        text={demo.text}
        mode={mode}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
      />
    </TextFrame>
  );
}

/* Typewriter ----------------------------------------------------------------------------------- */

export function TypewriterDemo() {
  const meta = variantMeta("typewriter");
  const demo = useTextDemo("Design. Animate. Ship.", "inView");
  const [multi, setMulti] = useState(true);
  const [cursor, setCursor] = useState(true);
  const [announce, setAnnounce] = useState(false);
  const text = multi ? [demo.text, "Then a second phrase", "And a third one ✨"] : demo.text;
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      options={
        <>
          <Switch label="Loop 3 phrases" checked={multi} onChange={setMulti} />
          <Switch label="Cursor" checked={cursor} onChange={setCursor} />
          <Switch label="announce" checked={announce} onChange={setAnnounce} />
        </>
      }
      customize={
        <TypewriterText
          as="p"
          text={["npm install motif", "npx motif add text"]}
          className="font-mono text-lg"
          classNames={{ cursor: "w-[0.55em] rounded-none bg-primary/60" }}
          typeSpeed={0.08}
        />
      }
      customizeLabel='classNames={{ cursor: "w-[0.55em] rounded-none bg-primary/60" }} typeSpeed={0.08}'
    >
      <TypewriterText
        as="h2"
        text={text}
        cursor={cursor}
        announce={announce}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
      />
    </TextFrame>
  );
}

/* Scramble ------------------------------------------------------------------------------------- */

type Charset = "default" | "binary" | "blocks" | "katakana";
const charsetOptions: readonly SegmentedOption<Charset>[] = [
  { value: "default", label: "A–z 0–9" },
  { value: "binary", label: "01" },
  { value: "blocks", label: "░▒▓" },
  { value: "katakana", label: "カナ" },
];
const charsets: Record<Charset, string> = {
  default: SCRAMBLE_CHARSET,
  binary: "01",
  blocks: "░▒▓█",
  katakana: "アイウエオカキクケコサシスセソタチツテト",
};

export function ScrambleDemo() {
  const meta = variantMeta("scramble");
  const demo = useTextDemo("Decrypting the future", "inView");
  const [charset, setCharset] = useState<Charset>("default");
  const [mono, setMono] = useState(false);
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      options={
        <>
          <Segmented
            label="charset"
            value={charset}
            options={charsetOptions}
            onChange={setCharset}
          />
          <Switch label="mono" checked={mono} onChange={setMono} />
        </>
      }
      customize={
        <ScrambleText
          as="p"
          text="ACCESS GRANTED"
          charset="01"
          mono
          duration={2}
          className="text-xl tracking-widest"
          classNames={{ glyph: "text-primary opacity-100" }}
        />
      }
      customizeLabel='charset="01" mono duration={2} classNames={{ glyph: "text-primary opacity-100" }}'
    >
      <ScrambleText
        as="h2"
        text={demo.text}
        charset={charsets[charset]}
        mono={mono}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
      />
    </TextFrame>
  );
}

/* Gradient ------------------------------------------------------------------------------------- */

type Speed = "2" | "4" | "8";
const speedOptions: readonly SegmentedOption<Speed>[] = [
  { value: "2", label: "2s" },
  { value: "4", label: "4s" },
  { value: "8", label: "8s" },
];

export function GradientDemo() {
  const meta = variantMeta("gradient");
  const demo = useTextDemo("Gradients that move with you", "mount");
  const [speed, setSpeed] = useState<Speed>("4");
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      options={
        <Segmented label="duration" value={speed} options={speedOptions} onChange={setSpeed} />
      }
      customize={
        <GradientText
          as="p"
          className="text-3xl font-bold [--gradient-text-from:var(--color-destructive)] [--gradient-text-via:var(--color-foreground)]"
        >
          Custom stops
        </GradientText>
      }
      customizeLabel="[--gradient-text-from:var(--color-destructive)] [--gradient-text-via:var(--color-foreground)]"
    >
      <GradientText
        as="h2"
        duration={Number(speed)}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
      >
        {demo.text}
      </GradientText>
    </TextFrame>
  );
}

/* Rotating words ------------------------------------------------------------------------------- */

export function RotatingWordsDemo() {
  const meta = variantMeta("rotating-words");
  const demo = useTextDemo("faster better together", "mount");
  const [announce, setAnnounce] = useState(false);
  const [loop, setLoop] = useState(true);
  const words = demo.text.split(/\s+/).filter(Boolean).slice(0, 12);
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      textLabel="Words (space separated)"
      options={
        <>
          <Switch label="loop" checked={loop} onChange={setLoop} />
          <Switch label="announce" checked={announce} onChange={setAnnounce} />
        </>
      }
      customize={
        <RotatingWordsText
          as="p"
          before="Made for"
          words={["designers", "engineers", "everyone"]}
          interval={1.2}
          className="text-2xl font-semibold"
          classNames={{ word: "text-primary", slot: "border-b-2 border-primary/40" }}
        />
      }
      customizeLabel='interval={1.2} classNames={{ word: "text-primary", slot: "border-b-2 …" }}'
    >
      <RotatingWordsText
        before="Build"
        words={words}
        after="with Motif"
        loop={loop}
        announce={announce}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
        classNames={{ word: "text-primary" }}
      />
    </TextFrame>
  );
}

/* Number ticker -------------------------------------------------------------------------------- */

type NumberFormatId = "plain" | "currency" | "percent" | "compact";
const formatOptions: readonly SegmentedOption<NumberFormatId>[] = [
  { value: "plain", label: "plain" },
  { value: "currency", label: "€ de-DE" },
  { value: "percent", label: "%" },
  { value: "compact", label: "compact" },
];
const formats: Record<NumberFormatId, { locale?: string; format?: Intl.NumberFormatOptions }> = {
  plain: {},
  currency: { locale: "de-DE", format: { style: "currency", currency: "EUR" } },
  percent: { format: { style: "percent", maximumFractionDigits: 1 } },
  compact: { format: { notation: "compact", maximumFractionDigits: 1 } },
};
const numberPresets: readonly TextPreset[] = [
  { id: "negative", label: "-42.5", text: "-42.5" },
  { id: "big", label: "Big", text: "1234567890" },
  { id: "fraction", label: "0.875", text: "0.875" },
  { id: "nan", label: "NaN", text: "not a number" },
  { id: "infinity", label: "Infinity", text: "Infinity" },
];

export function NumberTickerDemo() {
  const meta = variantMeta("number-ticker");
  const demo = useTextDemo("12480", "inView");
  const [formatId, setFormatId] = useState<NumberFormatId>("plain");
  const value = demo.text.trim() === "" ? Number.NaN : Number(demo.text);
  const { locale, format } = formats[formatId];
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      presets={numberPresets}
      textLabel="Value"
      options={
        <>
          <Segmented
            label="format"
            value={formatId}
            options={formatOptions}
            onChange={setFormatId}
          />
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<Shuffle aria-hidden />}
            onClick={() => demo.setText(String(Math.round(Math.random() * 40000 - 10000)))}
          >
            New value (mid-count)
          </Button>
        </>
      }
      customize={
        <NumberTickerText
          as="p"
          value={1999.99}
          locale="en-US"
          format={{ style: "currency", currency: "USD" }}
          className="text-3xl font-semibold text-primary"
        />
      }
      customizeLabel='locale="en-US" format={{ style: "currency", currency: "USD" }} className="text-primary"'
    >
      <NumberTickerText
        as="h2"
        value={value}
        locale={locale}
        format={format}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
      />
    </TextFrame>
  );
}

/* Highlight ------------------------------------------------------------------------------------ */

const highlightOptions: readonly SegmentedOption<HighlightTextVariant>[] = [
  { value: "marker", label: "marker" },
  { value: "underline", label: "underline" },
];

export function HighlightDemo() {
  const meta = variantMeta("highlight");
  const demo = useTextDemo("quiet, quick and purposeful", "inView");
  const [variant, setVariant] = useState<HighlightTextVariant>("marker");
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      textLabel="Phrase"
      options={
        <Segmented
          label="variant"
          value={variant}
          options={highlightOptions}
          onChange={setVariant}
        />
      }
      customize={
        <p className="max-w-xl text-lg">
          Override{" "}
          <HighlightText
            variant="underline"
            className="[--highlight-color:var(--color-destructive)] [--highlight-height:0.2em]"
          >
            the colour and thickness
          </HighlightText>{" "}
          with two CSS variables.
        </p>
      }
      customizeLabel='variant="underline" [--highlight-color:var(--color-destructive)] [--highlight-height:0.2em]'
    >
      <p className="max-w-xl text-center text-xl leading-relaxed text-foreground">
        Good motion is{" "}
        <HighlightText
          variant={variant}
          trigger={demo.trigger}
          play={demo.play}
          handleRef={demo.handleRef}
        >
          {demo.text}
        </HighlightText>
        , never decoration for its own sake.
      </p>
    </TextFrame>
  );
}

/* Blur in -------------------------------------------------------------------------------------- */

type BlurAmount = "4" | "8" | "16";
const blurOptions: readonly SegmentedOption<BlurAmount>[] = [
  { value: "4", label: "4px" },
  { value: "8", label: "8px" },
  { value: "16", label: "16px" },
];

export function BlurInDemo() {
  const meta = variantMeta("blur-in");
  const demo = useTextDemo("Clarity arrives one word at a time", "inView");
  const [blur, setBlur] = useState<BlurAmount>("8");
  return (
    <TextFrame
      meta={meta}
      demo={demo}
      options={<Segmented label="blur" value={blur} options={blurOptions} onChange={setBlur} />}
      customize={
        <BlurInText
          text="Slower, softer, italic"
          blur={20}
          stagger={0.2}
          className="text-2xl italic"
          classNames={{ word: "text-primary" }}
        />
      }
      customizeLabel='blur={20} stagger={0.2} className="italic" classNames={{ word: "text-primary" }}'
    >
      <BlurInText
        as="h2"
        text={demo.text}
        blur={Number(blur)}
        trigger={demo.trigger}
        play={demo.play}
        handleRef={demo.handleRef}
        className={HEADING}
      />
    </TextFrame>
  );
}
