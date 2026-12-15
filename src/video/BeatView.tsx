/**
 * 長尺用の図解。要素は cues のフレームで現れ、直近に現れた要素を強調する。
 * 座標は 1536x690 の領域(16:9 の字幕を避けた範囲)で組む。
 */
import { spring, useVideoConfig } from "remotion";
import type { BeatVisual } from "../domain/beats";
import { balancedWrap, charLength } from "../shared/text";
import { Person as Character } from "./metaphor/parts";
import { MetaphorStage } from "./metaphor/scenes";
import { StageView } from "./stage/StageView";
import { appear, clamp01, colors, sans, serif } from "./theme";

const W = 1536;
const H = 690;
const alertColor = "#d0705a";

type Tone = "plain" | "accent" | "alert" | "muted" | undefined;
const toneColor = (t: Tone) =>
  t === "accent" ? colors.accent : t === "alert" ? alertColor : t === "muted" ? colors.inkDim : colors.ink;

interface Ctx {
  frame: number;
  cues: number[];
  /** i 番目の要素の現れ具合(0〜1) */
  p: (i: number, length?: number) => number;
  /** i 番目が、いま直近に現れた要素か */
  latest: (i: number) => boolean;
}

function makeContext(frame: number, cues: number[]): Ctx {
  const shown = cues.filter((c) => c <= frame);
  const newest = shown.length ? Math.max(...shown) : -1;
  return {
    frame,
    cues,
    p: (i, length = 16) => appear(frame, cues[i] ?? 0, length),
    // 冒頭にまとめて出た要素は強調しない
    latest: (i) => newest > 30 && Math.abs((cues[i] ?? -99) - newest) <= 8,
  };
}

const Text: React.FC<{
  x: number;
  y: number;
  text: string;
  size: number;
  perLine?: number;
  color?: string;
  anchor?: "start" | "middle" | "end";
  weight?: number;
  family?: string;
  opacity?: number;
  /** "middle" は y を行全体の中央にする */
  align?: "top" | "middle" | "bottom";
}> = ({ x, y, text, size, perLine = 40, color = colors.ink, anchor = "middle", weight = 500, family = serif, opacity = 1, align = "middle" }) => {
  const lines = text.split("\n").flatMap((t) => balancedWrap(t, perLine, 4));
  const gap = size * 1.45;
  const total = gap * (lines.length - 1);
  const first = align === "middle" ? y - total / 2 + size * 0.36 : align === "top" ? y + size : y - total;
  return (
    <g opacity={opacity}>
      {lines.map((l, i) => (
        <text key={i} x={x} y={first + i * gap} textAnchor={anchor} fill={color} fontFamily={family} fontWeight={weight} fontSize={size}>
          {l}
        </text>
      ))}
    </g>
  );
};

const Callout: React.FC<{ text: string; opacity: number; y?: number; center?: number }> = ({ text, opacity, y = 590, center = W / 2 }) => {
  const width = Math.min(W - 80, charLength(text) * 52 + 100);
  return (
    <g opacity={opacity} transform={`translate(0 ${(1 - opacity) * 10})`}>
      <rect x={center - width / 2} y={y - 46} width={width} height={90} fill="rgba(192,138,74,0.16)" stroke={colors.accent} strokeWidth={3} />
      <Text x={center} y={y} text={text} size={50} weight={700} perLine={60} />
    </g>
  );
};

type Of<T extends BeatVisual["type"]> = Extract<BeatVisual, { type: T }>;

const Chrono: React.FC<{ v: Of<"chrono">; c: Ctx }> = ({ v, c }) => {
  const column = (W - 40) / v.events.length;
  const x = (i: number) => 20 + column * (i + 0.5);
  const reached = Math.max(0, ...v.events.map((_, i) => (c.p(i) > 0 ? x(i) * c.p(i, 24) : 0)));
  const perLine = Math.max(6, Math.floor((column - 20) / 54));
  // 項目が少ないときは、余白を残さないように拡大する
  const zoom = v.events.length <= 3 ? 1.12 : 1;
  return (
    <g transform={`translate(${W / 2} 330) scale(${zoom}) translate(${-W / 2} -310)`}>
      <path d={`M20 300H${W - 20}`} stroke={colors.inkFaint} strokeWidth={2} strokeDasharray="4 10" />
      <path d={`M20 300H${Math.max(20, reached)}`} stroke={colors.inkDim} strokeWidth={4} />
      {v.events.map((e, i) => {
        const o = c.p(i);
        const hot = c.latest(i);
        const color = e.tone ? toneColor(e.tone) : colors.ink;
        return (
          <g key={i} opacity={o} transform={`translate(0 ${(1 - o) * 14})`}>
            <Text x={x(i)} y={185} text={e.when} size={Math.min(78, Math.floor((column - 20) / Math.max(1, charLength(e.when) * 0.82)))} weight={700} color={color} />
            <circle cx={x(i)} cy={300} r={hot ? 28 : 19} fill={e.tone === "alert" ? alertColor : colors.accent} />
            {hot && <circle cx={x(i)} cy={300} r={46} fill="none" stroke={colors.accent} strokeWidth={4} />}
            <Text x={x(i)} y={372} align="top" text={e.label} size={54} perLine={perLine} color={hot ? colors.ink : colors.inkDim} />
          </g>
        );
      })}
    </g>
  );
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 箱の中心から相手へ向かう直線が、箱の縁と交わる点 */
function edge(box: Box, toward: { x: number; y: number }, pad = 10) {
  const dx = toward.x - box.x;
  const dy = toward.y - box.y;
  const scale = Math.min(
    dx ? (box.w / 2 + pad) / Math.abs(dx) : Infinity,
    dy ? (box.h / 2 + pad) / Math.abs(dy) : Infinity,
  );
  return { x: box.x + dx * Math.min(1, scale), y: box.y + dy * Math.min(1, scale) };
}

const Relation: React.FC<{ v: Of<"relation">; c: Ctx }> = ({ v, c }) => {
  const big = v.nodes.length <= 2 ? 1.2 : 1;
  const boxes = v.nodes.map((n) => {
    // 幅の指定が無ければ、言葉の長さに合わせる
    const longest = Math.max(...[n.label, n.sub ?? ""].flatMap((t) => t.split("\n")).map(charLength));
    const w = n.w ? n.w * 1.2 * big : Math.max(300, Math.min(540, longest * 62 + 80)) * big;
    const perLine = Math.max(4, Math.floor((w - 36) / (60 * big)));
    const labelLines = n.label.split("\n").flatMap((t) => balancedWrap(t, perLine, 4)).length;
    const subPerLine = Math.max(6, Math.floor((w - 32) / (44 * big)));
    const subLines = n.sub ? n.sub.split("\n").flatMap((t) => balancedWrap(t, subPerLine, 4)).length : 0;
    const labelHeight = labelLines * 84 * big;
    const subHeight = subLines ? subLines * 62 * big + 10 : 0;
    return { x: (n.x / 100) * W, y: 20 + (n.y / 100) * 600, w, h: Math.max(170 * big, labelHeight + subHeight + 56), labelHeight, subHeight, perLine, subPerLine };
  });
  const bend = Math.max(0, ...v.links.map((l) => Math.abs(l.bend ?? 0))) * 0.5;
  const minX = Math.min(...boxes.map((b) => b.x - b.w / 2)) - bend;
  const maxX = Math.max(...boxes.map((b) => b.x + b.w / 2)) + bend;
  const minY = Math.min(...boxes.map((b) => b.y - b.h / 2)) - bend * 0.3;
  const maxY = Math.max(...boxes.map((b) => b.y + b.h / 2)) + bend * 0.3;
  const zoom = Math.min(1.8, (W + 120) / (maxX - minX), 640 / (maxY - minY));
  return (
    <g transform={`translate(${W / 2} 330) scale(${zoom}) translate(${-(minX + maxX) / 2} ${-(minY + maxY) / 2})`}>
      {v.links.map((l, k) => {
        const i = v.nodes.findIndex((n) => n.id === l.from);
        const j = v.nodes.findIndex((n) => n.id === l.to);
        const a = boxes[i];
        const b = boxes[j];
        const bend = l.bend ?? 0;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const control = { x: mx - ((b.y - a.y) / len) * bend, y: my + ((b.x - a.x) / len) * bend };
        const from = edge(a, bend ? control : b);
        const to = edge(b, bend ? control : a, 16);
        const index = v.nodes.length + k;
        const t = c.p(index, 20);
        const angle = Math.atan2(to.y - (bend ? control.y : from.y), to.x - (bend ? control.x : from.x));
        const head = [-0.45, 0.45].map((d) => `${to.x - 22 * Math.cos(angle + d)},${to.y - 22 * Math.sin(angle + d)}`);
        const label = bend ? { x: (mx + control.x) / 2, y: (my + control.y) / 2 } : { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        const d = bend ? `M${from.x} ${from.y}Q${control.x} ${control.y} ${to.x} ${to.y}` : `M${from.x} ${from.y}L${to.x} ${to.y}`;
        const color = c.latest(index) ? colors.accent : colors.inkDim;
        return (
          <g key={k} opacity={t > 0 ? 1 : 0}>
            {l.dashed ? (
              <path d={d} stroke={color} strokeWidth={3} fill="none" strokeDasharray="10 10" opacity={t} />
            ) : (
              <path d={d} stroke={color} strokeWidth={3.5} fill="none" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - t} />
            )}
            <polygon points={`${to.x},${to.y} ${head.join(" ")}`} fill={color} opacity={clamp01((t - 0.8) * 5)} />
            {l.label && (
              <g opacity={t}>
                <rect x={label.x - (charLength(l.label) * 44 + 20) / 2} y={label.y - 37} width={charLength(l.label) * 44 + 20} height={74} fill={colors.night} opacity={0.92} />
                <Text x={label.x} y={label.y} text={l.label} size={44} color={colors.ink} />
              </g>
            )}
          </g>
        );
      })}
      {v.nodes.map((n, i) => {
        const box = boxes[i];
        const o = c.p(i);
        const hot = c.latest(i);
        const color = toneColor(n.tone);
        const stroke = n.tone === "alert" ? alertColor : hot || n.tone === "accent" ? colors.accent : colors.inkFaint;
        const top = box.y - (box.labelHeight + box.subHeight) / 2;
        return (
          <g key={n.id} opacity={o} transform={`translate(0 ${(1 - o) * 14})`}>
            <rect x={box.x - box.w / 2} y={box.y - box.h / 2} width={box.w} height={box.h} fill={colors.night} />
            <rect
              x={box.x - box.w / 2}
              y={box.y - box.h / 2}
              width={box.w}
              height={box.h}
              fill={hot ? "rgba(192,138,74,0.14)" : "rgba(231,220,195,0.04)"}
              stroke={stroke}
              strokeWidth={hot ? 4 : 2}
              strokeDasharray={n.tone === "muted" ? "9 8" : undefined}
            />
            <Text x={box.x} y={top + box.labelHeight / 2} text={n.label} size={60 * big} weight={700} perLine={box.perLine} color={color} />
            {n.sub && (
              <Text x={box.x} y={top + box.labelHeight + 10 + (box.subHeight - 10) / 2} text={n.sub} size={44 * big} perLine={box.subPerLine} color={colors.inkDim} />
            )}
          </g>
        );
      })}
    </g>
  );
};

/** 0 を基線にした棒グラフ。軸を切り詰めない */
const Bars: React.FC<{ v: Of<"bars">; c: Ctx }> = ({ v, c }) => {
  const values = v.items.map((i) => i.value);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const top = 80;
  const bottom = v.callout ? 430 : 540;
  const y = (n: number) => bottom - ((n - min) / (max - min || 1)) * (bottom - top);
  // 人物の反応を添える場合は、右側を空ける
  const spare = v.reactor ? 340 : 0;
  const area = v.side ? { from: 560, width: W - 600 - spare } : { from: 100, width: W - 160 - spare };
  const column = Math.min(500, area.width / v.items.length);
  const left = area.from + (area.width - column * v.items.length) / 2;
  const width = Math.min(300, column * 0.66);
  return (
    <g>
      <path d={`M${left - 20} ${y(0)}H${left + column * v.items.length + 20}`} stroke={colors.inkDim} strokeWidth={3} />
      <Text x={left - 36} y={y(0)} text="0" size={40} anchor="end" color={colors.inkDim} family={sans} />
      {v.items.map((item, i) => {
        const x = left + column * (i + 0.5);
        const t = c.p(i, 24);
        const value = item.value * t;
        const high = Math.min(y(value), y(0));
        const height = Math.abs(y(value) - y(0));
        const hot = c.latest(i);
        const fill = item.tone === "alert" ? alertColor : item.tone === "accent" || hot ? colors.accent : colors.inkDim;
        return (
          <g key={i} opacity={clamp01(t * 3)}>
            <rect x={x - width / 2} y={high} width={width} height={height} fill={fill} opacity={0.88} />
            <Text x={x} y={item.value < 0 ? y(value) + 52 : y(value) - 52} text={item.display} size={76} weight={700} color={toneColor(item.tone)} opacity={t} />
            <Text x={x} y={bottom + (min < 0 ? 94 : 22)} align="top" text={item.label} size={50} perLine={Math.max(6, Math.floor(column / 52))} color={hot ? colors.ink : colors.inkDim} />
          </g>
        );
      })}
      {v.callout && <Callout text={v.callout.text} opacity={c.p(v.items.length)} y={605} center={(W - spare) / 2} />}
      {v.side && <Side items={v.side} c={c} start={v.items.length + (v.callout ? 1 : 0)} />}
    </g>
  );
};

const niceStep = (span: number) => {
  const raw = span / 5;
  const base = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * base).find((s) => s >= raw)!;
};

const Series: React.FC<{ v: Of<"series">; c: Ctx }> = ({ v, c }) => {
  const step = niceStep(Math.max(0, ...v.values) - Math.min(0, ...v.values));
  const min = Math.floor(Math.min(0, ...v.values) / step) * step;
  const max = Math.ceil(Math.max(0, ...v.values) / step) * step;
  const left = v.side ? 580 : 60;
  const right = W + (v.reactor ? -200 : 90);
  const x = (i: number) => left + (i / (v.values.length - 1)) * (right - left);
  const spanStart = v.draw.length + v.marks.length;
  const y = (n: number) => 570 - ((n - min) / (max - min || 1)) * 510;
  // 現在どの位置まで線を描いたか
  let reach = 0;
  v.draw.forEach((d, k) => {
    reach += (d.index - reach) * c.p(k, 36);
  });
  const whole = Math.floor(reach);
  const points = v.values.slice(0, whole + 1).map((n, i) => `${x(i)},${y(n)}`);
  if (whole < v.values.length - 1 && reach > whole) {
    const f = reach - whole;
    points.push(`${x(reach)},${y(v.values[whole] + (v.values[whole + 1] - v.values[whole]) * f)}`);
  }
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <path d={`M${left} ${y(t)}H${right}`} stroke={t === 0 ? colors.ink : colors.inkFaint} strokeWidth={t === 0 ? 5 : 1.5} strokeDasharray={t === 0 ? undefined : "3 9"} />
          <Text x={left - 18} y={y(t)} text={String(t).replace("-", "−")} size={44} anchor="end" color={t === 0 ? colors.ink : colors.inkDim} family={sans} />
        </g>
      ))}
      <Text x={left + 10} y={14} text={v.unit} size={34} anchor="start" color={colors.inkDim} family={sans} />
      {(v.spans ?? []).map((s, k) => {
        const o = c.p(spanStart + k, 24);
        const color = s.tone === "alert" ? alertColor : colors.accent;
        return (
          <g key={k} opacity={o}>
            <rect x={x(s.from)} y={40} width={(x(s.to) - x(s.from)) * o} height={540} fill={color} opacity={0.16} />
            <Text x={(x(s.from) + x(s.to)) / 2} y={76 + (k % 2) * 60} text={s.label} size={46} weight={700} color={color} />
          </g>
        );
      })}
      {v.side && <Side items={v.side} c={c} start={spanStart + (v.spans?.length ?? 0)} />}
      {v.xTicks.map((t) => (
        <Text key={t.index} x={x(t.index)} y={622} text={t.label} size={40} color={colors.inkDim} family={sans} />
      ))}
      <polyline points={points.join(" ")} stroke={colors.ink} strokeWidth={9} fill="none" strokeLinejoin="round" />
      {v.marks.map((m, k) => {
        const o = c.p(v.draw.length + k) * (reach >= m.index - 0.05 ? 1 : 0);
        const px = x(m.index);
        const py = y(v.values[m.index]);
        const beside = m.place === "left" || m.place === "right";
        return (
          <g key={k} opacity={o}>
            <circle cx={px} cy={py} r={20} fill={alertColor} />
            <Text
              x={beside ? px + (m.place === "left" ? -44 : 44) : Math.max(left + 240, Math.min(right - 240, px))}
              y={beside ? py : py + (m.place === "below" ? 60 : -64)}
              anchor={beside ? (m.place === "left" ? "end" : "start") : "middle"}
              text={m.label}
              size={50}
              weight={700}
              color={alertColor}
            />
          </g>
        );
      })}
    </g>
  );
};

const Units: React.FC<{ v: Of<"units">; c: Ctx }> = ({ v, c }) => {
  const span = W - (v.reactor ? 330 : 0);
  const column = span / v.groups.length;
  const gap = 12;
  const area = v.callout ? 400 : 480;
  const base = Math.max(...v.groups.map((g) => g.count)) <= 12 ? 120 : 64;
  const columnsFor = (count: number) => Math.max(1, Math.min(10, Math.ceil(Math.sqrt(count * 1.8))));
  const size = Math.min(
    base,
    ...v.groups.map((g) => Math.min((column - 30) / columnsFor(g.count), (area - 20) / Math.ceil(g.count / columnsFor(g.count))) - gap),
  );
  return (
    <g>
      {v.groups.map((g, i) => {
        const cols = columnsFor(g.count);
        const rows = Math.ceil(g.count / cols);
        const x0 = column * (i + 0.5) - (cols * (size + gap) - gap) / 2;
        const y0 = 10 + (area - (rows * (size + gap) - gap)) / 2;
        const t = c.p(i, 36);
        const fill = g.tone === "alert" ? alertColor : g.tone === "accent" ? colors.accent : colors.ink;
        return (
          <g key={i} opacity={clamp01(t * 4)}>
            {Array.from({ length: g.count }, (_, n) => (
              <rect
                key={n}
                x={x0 + (n % cols) * (size + gap)}
                y={y0 + Math.floor(n / cols) * (size + gap)}
                width={size}
                height={size}
                fill={fill}
                opacity={clamp01(t * g.count - n) * 0.88}
              />
            ))}
            <Text x={column * (i + 0.5)} y={area + 70} text={g.label} size={58} weight={700} perLine={Math.floor(column / 60)} color={c.latest(i) ? colors.accent : colors.ink} />
          </g>
        );
      })}
      {v.callout && <Callout text={v.callout.text} opacity={c.p(v.groups.length)} y={592} center={span / 2} />}
    </g>
  );
};

const Table: React.FC<{ v: Of<"table">; c: Ctx }> = ({ v, c }) => {
  const headWidth = 460;
  const cellWidth = Math.min(820, (W - 40 - headWidth) / v.columns.length);
  const left = (W - headWidth - cellWidth * v.columns.length) / 2;
  const rowHeight = Math.min(230, (v.callout ? 430 : 540) / v.rows.length);
  const top = 100;
  let index = 0;
  const height = top + rowHeight * v.rows.length + (v.callout ? 110 : 0);
  return (
    <g transform={`translate(0 ${Math.max(0, (640 - height) / 2)})`}>
      {v.columns.map((name, i) => (
        <Text key={i} x={left + headWidth + cellWidth * (i + 0.5)} y={56} text={name} size={52} weight={700} color={colors.accent} />
      ))}
      <path d={`M${left} ${top}H${W - left}`} stroke={colors.inkDim} strokeWidth={2} />
      {v.rows.map((row, r) => {
        const headIndex = index++;
        const y = top + rowHeight * r;
        const cells = row.cells.map((cell, i) => {
          const k = index++;
          const o = c.p(k);
          const hot = c.latest(k);
          const x = left + headWidth + cellWidth * i;
          return (
            <g key={i} opacity={o}>
              <rect x={x + 8} y={y + 10} width={cellWidth - 16} height={rowHeight - 20} fill={hot ? "rgba(192,138,74,0.18)" : "rgba(231,220,195,0.05)"} stroke={hot ? colors.accent : "none"} strokeWidth={3} />
              <Text x={x + cellWidth / 2} y={y + rowHeight / 2} text={cell.text} size={62} perLine={Math.floor((cellWidth - 40) / 62)} color={toneColor(cell.tone)} />
            </g>
          );
        });
        return (
          <g key={r}>
            <Text x={left + headWidth / 2} y={y + rowHeight / 2} text={row.head} size={62} weight={700} perLine={Math.floor((headWidth - 24) / 62)} opacity={c.p(headIndex)} />
            {cells}
            <path d={`M${left} ${y + rowHeight}H${W - left}`} stroke={colors.inkFaint} strokeWidth={1} />
          </g>
        );
      })}
      {v.callout && <Callout text={v.callout.text} opacity={c.p(index)} y={height - 45} />}
    </g>
  );
};

const Sketch: React.FC<{ v: Of<"sketch">; c: Ctx }> = ({ v, c }) => {
  const all = v.lines.flatMap((l) => l.points);
  const min = Math.min(0, ...all);
  const max = Math.max(...all);
  const length = Math.max(...v.lines.map((l) => (l.start ?? 0) + l.points.length));
  const left = -20;
  const right = W + (v.reactor ? -210 : 90);
  const x = (i: number) => left + (i / (length - 1)) * (right - left);
  const y = (n: number) => 560 - ((n - min) / (max - min || 1)) * 480;
  const named = v.lines.map((l, i) => ({ l, i })).filter((e) => e.l.label);
  return (
    <g>
      <path d={`M${left} 40V580H${right + 20}`} stroke={colors.inkDim} strokeWidth={2.5} fill="none" />
      <Text x={left} y={16} text={v.yLabel} size={44} anchor="start" color={colors.inkDim} family={sans} />
      <Text x={right} y={625} text={`${v.xLabel} →`} size={44} anchor="end" color={colors.inkDim} family={sans} />
      {v.lines.map((l, i) => {
        const t = c.p(i, 45);
        const d = l.points.map((n, k) => `${k ? "L" : "M"}${x((l.start ?? 0) + k)} ${y(n)}`).join("");
        const color = toneColor(l.tone);
        const id = `clip-${i}-${l.points.length}`;
        const from = x(l.start ?? 0);
        const to = x((l.start ?? 0) + l.points.length - 1);
        // 破線も左から順に現れるよう、切り抜き幅で描く
        return (
          <g key={i} opacity={t > 0 ? 1 : 0}>
            <clipPath id={id}>
              <rect x={from - 6} y={0} width={(to - from + 12) * t} height={H} />
            </clipPath>
            <path d={d} stroke={color} strokeWidth={9} fill="none" strokeLinejoin="round" strokeDasharray={l.dashed ? "22 16" : undefined} clipPath={`url(#${id})`} />
          </g>
        );
      })}
      {named.map(({ l, i }, k) => (
        <g key={i} opacity={c.p(i)}>
          <path d={`M${right - 460} ${52 + k * 72}h72`} stroke={toneColor(l.tone)} strokeWidth={9} strokeDasharray={l.dashed ? "22 16" : undefined} />
          <Text x={right - 366} y={52 + k * 72} text={l.label!} size={48} anchor="start" />
        </g>
      ))}
      {v.marks.map((m, k) => {
        const line = v.lines[m.line];
        if (!line || m.index >= line.points.length) return null;
        const px = x((line.start ?? 0) + m.index);
        const py = y(line.points[m.index]);
        const o = c.p(v.lines.length + k);
        const half = (charLength(m.label) * 52) / 2;
        return (
          <g key={k} opacity={o}>
            <circle cx={px} cy={py} r={18} fill={colors.accent} />
            <Text x={Math.max(left + half + 10, Math.min(right - half - 10, px))} y={py + (m.below ? 60 : -56)} text={m.label} size={52} weight={700} />
          </g>
        );
      })}
    </g>
  );
};

const Fork: React.FC<{ v: Of<"fork">; c: Ctx }> = ({ v, c }) => {
  const all = [...v.history, ...v.futures.flatMap((f) => f.points)];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const y = (n: number) => 560 - ((n - min) / (max - min || 1)) * 480;
  const now = 640;
  const hx = (i: number) => 60 + (i / (v.history.length - 1)) * (now - 60);
  const last = v.history[v.history.length - 1];
  const drawn = appear(c.frame, 4, 50);
  const resolved = v.resolve ? c.p(v.futures.length, 30) : 0;
  return (
    <g>
      <path d={`M${now} ${v.resolve ? 110 : 30}V600`} stroke={colors.accent} strokeWidth={4} strokeDasharray="8 10" opacity={drawn} />
      <Text x={now} y={636} text={v.nowLabel} size={52} weight={700} color={colors.accent} opacity={drawn} />
      <path
        d={v.history.map((n, i) => `${i ? "L" : "M"}${hx(i)} ${y(n)}`).join("")}
        stroke={colors.ink}
        strokeWidth={12}
        fill="none"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - drawn}
      />
      {v.futures.map((f, k) => {
        const t = c.p(k, 36);
        const points = [last, ...f.points];
        const x = (i: number) => now + (i / (points.length - 1)) * (1060 - now);
        const chosen = v.resolve?.index === k;
        const fade = v.resolve && !chosen ? 1 - 0.75 * resolved : 1;
        const color = f.tone ? toneColor(f.tone) : colors.ink;
        const id = `fork-${k}`;
        const end = y(points[points.length - 1]);
        return (
          <g key={k} opacity={t > 0 ? fade : 0}>
            <clipPath id={id}>
              <rect x={now - 4} y={0} width={(1060 - now + 14) * t} height={H} />
            </clipPath>
            <path
              d={points.map((n, i) => `${i ? "L" : "M"}${x(i)} ${y(n)}`).join("")}
              stroke={color}
              strokeWidth={chosen && resolved > 0.5 ? 15 : 9}
              fill="none"
              strokeDasharray={chosen && resolved > 0.5 ? undefined : "16 12"}
              clipPath={`url(#${id})`}
            />
            <Text x={1095} y={end} anchor="start" text={f.label} size={62} perLine={7} weight={700} color={color} opacity={t} />
          </g>
        );
      })}
      {v.resolve && <Callout text={v.resolve.label} opacity={resolved} y={44} />}
    </g>
  );
};

/** 立場を示す簡素な人の形 */
const Person: React.FC<{ x: number; y: number; color: string }> = ({ x, y, color }) => (
  <g fill="none" stroke={color} strokeWidth={4}>
    <circle cx={x} cy={y} r={24} />
    <path d={`M${x - 46} ${y + 78}c0 -32 20 -48 46 -48s46 16 46 48`} strokeLinecap="round" />
  </g>
);

const Perspectives: React.FC<{ v: Of<"perspectives">; c: Ctx }> = ({ v, c }) => {
  let index = 0;
  const people = v.sides.some((s) => s.person);
  const head = (people ? 130 : 0) + (v.sides.some((s) => s.sub) ? 180 : 130);
  const rows = Math.max(...v.sides.map((s) => s.items.length));
  const height = head + rows * 160 + (v.bridge ? 110 : 0);
  // 項目が少なくても余白が偏らないように、全体を縦の中央に置く
  const top0 = Math.max(0, (650 - height) / 2);
  const nameY = (people ? 130 : 0) + 54;
  return (
    <g transform={`translate(0 ${top0})`}>
      <path d={`M${W / 2} 10V${head + rows * 160}`} stroke={colors.inkFaint} strokeWidth={3} strokeDasharray="6 10" />
      {v.sides.map((s, k) => {
        const center = W * (k ? 0.75 : 0.25);
        const color = toneColor(s.tone);
        const o = appear(c.frame, 4 + k * 8, 16);
        return (
          <g key={k}>
            <g opacity={o}>
              {s.person && <Person x={center} y={42} color={color} />}
              <Text x={center} y={nameY} text={s.name} size={84} perLine={9} weight={700} color={color} />
              {s.sub && <Text x={center} y={nameY + 80} text={s.sub} size={48} color={colors.inkDim} />}
            </g>
            {s.items.map((item, i) => {
              const n = index++;
              const t = c.p(n);
              const hot = c.latest(n);
              const top = head + i * 160;
              return (
                <g key={i} opacity={t} transform={`translate(0 ${(1 - t) * 14})`}>
                  <rect x={center - 375} y={top} width={750} height={138} fill={hot ? "rgba(192,138,74,0.18)" : "rgba(231,220,195,0.05)"} stroke={hot ? colors.accent : colors.inkFaint} strokeWidth={hot ? 6 : 2.5} />
                  <Text x={center} y={top + 69} text={item.text} size={68} perLine={10} />
                </g>
              );
            })}
          </g>
        );
      })}
      {v.bridge && <Callout text={v.bridge.text} opacity={c.p(index)} y={head + rows * 160 + 60} />}
    </g>
  );
};

const Side: React.FC<{ items: NonNullable<Of<"series">["side"]>; c: Ctx; start: number }> = ({ items, c, start }) => (
  <g>
    {items.map((item, i) => {
      const t = c.p(start + i, 20);
      const y = 330 + (i - (items.length - 1) / 2) * 200;
      return (
        <g key={i} opacity={t} transform={`translate(${(1 - t) * -20} 0)`}>
          <Text x={200} y={y - 28} text={item.value} size={Math.min(96, Math.floor(440 / Math.max(1, charLength(item.value) * 0.72)))} weight={700} color={toneColor(item.tone)} />
          <Text x={200} y={y + 62} text={item.label} size={46} perLine={9} color={colors.inkDim} />
        </g>
      );
    })}
  </g>
);

/** 保存した出典の原文を示し、言葉に合わせて該当箇所に線を引く */
const Document: React.FC<{ v: Of<"document">; c: Ctx; unit: number }> = ({ v, c, unit }) => {
  const marks = v.highlights
    .map((h, i) => ({ ...h, i, at: v.excerpt.indexOf(h.phrase) }))
    .filter((h) => h.at >= 0)
    .sort((a, b) => a.at - b.at);
  const parts: React.ReactNode[] = [];
  let done = 0;
  for (const m of marks) {
    if (m.at < done) continue;
    parts.push(v.excerpt.slice(done, m.at));
    parts.push(
      <span
        key={m.i}
        style={{
          backgroundImage: "linear-gradient(transparent 58%, rgba(192,138,74,0.55) 58%)",
          backgroundRepeat: "no-repeat",
          backgroundSize: `${c.p(m.i, 36) * 100}% 100%`,
        }}
      >
        {m.phrase}
      </span>,
    );
    done = m.at + m.phrase.length;
  }
  parts.push(v.excerpt.slice(done));
  const size = (v.excerpt.length > 260 ? 38 : v.excerpt.length > 150 ? 46 : 68) * unit;
  return (
    <div style={{ width: "100%", flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 22 * unit }}>
      <div style={{ width: "96%", padding: `${28 * unit}px ${48 * unit}px`, background: "rgba(231,220,195,0.08)", border: `2px solid ${colors.inkFaint}`, opacity: appear(c.frame, 4), transform: `scale(${1 + 0.045 * c.p(0, 60)})` }}>
        <div style={{ fontFamily: sans, fontSize: 32 * unit, color: colors.accent, marginBottom: 14 * unit }}>{v.meta}</div>
        <div style={{ fontFamily: serif, fontSize: size, lineHeight: 1.65, color: colors.ink }}>{parts}</div>
      </div>
      {(v.gist ?? []).map((g, i) => {
        const t = c.p(v.highlights.length + i);
        return (
          <div key={i} style={{ fontFamily: serif, fontWeight: 700, fontSize: 56 * unit, color: colors.ink, opacity: t, borderLeft: `4px solid ${colors.accent}`, paddingLeft: 18 * unit }}>
            {g.text}
          </div>
        );
      })}
    </div>
  );
};

/** グラフの横で見ている人物。指定の言葉で、姿勢と表情が変わる */
const Reaction: React.FC<{ mood: "surprise" | "confused" | "worry" | "relief"; frame: number; at: number }> = ({ mood, frame, at }) => {
  const { fps } = useVideoConfig();
  const t = frame < at ? 0 : spring({ frame: frame - at, fps, config: { damping: 14, mass: 0.7 } });
  const after = frame >= at;
  const face = !after ? "calm" : mood === "relief" ? "smile" : mood;
  const raise = !after ? 0 : mood === "surprise" ? Math.min(1, t) : mood === "relief" ? Math.min(1, t) * 0.8 : 0;
  const jump = after && (mood === "surprise" || mood === "relief") ? Math.sin(Math.PI * Math.min(1, t)) * 34 : 0;
  const mark = mood === "surprise" ? "!" : mood === "confused" ? "?" : null;
  return (
    <g transform={`translate(${W - 10} ${600 - jump})`} opacity={appear(frame, 4)}>
      <path d="M-130 4H130" stroke={colors.inkFaint} strokeWidth={4} transform={`translate(0 ${jump})`} />
      <g transform="scale(-1.15 1.15)">
        <Character mood={face} raise={raise} reach={after && mood === "confused" ? 0.55 : 0} />
      </g>
      {after && mark && (
        <text x={0} y={-440} textAnchor="middle" fontFamily={serif} fontWeight={700} fontSize={150} fill={alertColor} opacity={Math.min(1, t)}>
          {mark}
        </text>
      )}
      {after && mood === "worry" && <path d="M-110 -330q-30 46 0 60q30 -14 0 -60Z" fill="#8fb8d0" opacity={Math.min(1, t)} transform={`translate(0 ${((frame - at) % 36) * 1.2})`} />}
    </g>
  );
};

export const BeatView: React.FC<{ visual: BeatVisual; frame: number; cues: number[]; reserve?: boolean }> = ({ visual: v, frame, cues, reserve }) => {
  const { width, height } = useVideoConfig();
  const c = makeContext(frame, cues);
  if (v.type === "storybook") return null;
  if (v.type === "metaphor") return <MetaphorStage scene={v.scene} caption={v.caption} tag={v.tag} frame={frame} cues={cues} />;
  if (v.type === "scene") return <StageView scene={v.scene} caption={v.caption} labels={v.labels} frame={frame} cues={cues} />;
  const note = "note" in v ? v.note : undefined;
  return (
    <div style={{ position: "absolute", left: width * (reserve ? 0.025 : 0.04), top: height * 0.05, width: width * (reserve ? 0.8 : 0.92), height: height * 0.71, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ fontFamily: serif, fontWeight: 700, fontSize: height * 0.052, color: colors.ink, letterSpacing: "0.1em", opacity: appear(frame, 2), height: height * 0.085, whiteSpace: "nowrap" }}>
        {v.title}
      </div>
      {v.type === "document" && <Document v={v} c={c} unit={height / 1080} />}
      <svg viewBox={`0 0 ${W} 665`} style={{ width: "100%", flex: 1, minHeight: 0, overflow: "visible", display: v.type === "document" ? "none" : undefined }}>
        {v.type === "fork" && <Fork v={v} c={c} />}
        {v.type === "perspectives" && <Perspectives v={v} c={c} />}
        {v.type === "chrono" && <Chrono v={v} c={c} />}
        {v.type === "relation" && <Relation v={v} c={c} />}
        {v.type === "bars" && <Bars v={v} c={c} />}
        {v.type === "series" && <Series v={v} c={c} />}
        {v.type === "units" && <Units v={v} c={c} />}
        {v.type === "table" && <Table v={v} c={c} />}
        {v.type === "sketch" && <Sketch v={v} c={c} />}
        {"reactor" in v && v.reactor && <Reaction mood={v.reactor.mood} frame={frame} at={cues[cues.length - 1] ?? 0} />}
      </svg>
      {note && <div style={{ fontFamily: sans, fontSize: height * 0.024, color: colors.inkDim, marginTop: height * 0.004, whiteSpace: "nowrap" }}>{note}</div>}
    </div>
  );
};
