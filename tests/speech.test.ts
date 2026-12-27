import { describe, expect, it } from "vitest";
import { numberWords, speakable, speechParts } from "@/lib/speech/text";
import { halve, wav } from "@/lib/speech/voice";
import { spokenParts } from "@/app/app/_components/spoken";

/** A wrong amount or date read aloud is worse than none, so these spell out what must be heard. */
const CASES: [string, string][] = [
  ["Betaal € 48 vóór 15 januari.", "Betaal acht en veertig euro vóór vijftien januari."],
  ["Betaal € 1.284,50 op 23-02-2027.", "Betaal duizend tweehonderd vier en tachtig euro en vijftig cent op drie en twintig februari tweeduizend zeven en twintig."],
  ["Het kost € 48,- of 12,99 euro.", "Het kost acht en veertig euro of twaalf euro en negen en negentig cent."],
  ["€0,45 per minuut", "vijf en veertig cent per minuut"],
  ["Dat is € 3,5 miljoen.", "Dat is drie komma vijf miljoen euro."],
  ["Bel 0800-0543 of 06-12345678.", "Bel nul acht nul nul, nul vijf vier drie of nul zes, één twee drie vier vijf zes zeven acht."],
  ["Bel 0900-8844 (€ 0,10 per minuut).", "Bel nul negen nul nul, acht acht vier vier, tien cent per minuut."],
  ["Bel 112.", "Bel één één twee."],
  ["Om 9.30 uur, of van 11:00-12:00 uur.", "Om negen uur dertig, of van elf uur tot twaalf uur."],
  ["Kijk op www.belastingdienst.nl.", "Kijk op belastingdienst punt nl."],
  ["Aanslag 2027, 10,3% meer", "Aanslag tweeduizend zeven en twintig, tien komma drie procent meer"],
  ["Binnen 2-3 weken de 1e termijn", "Binnen twee tot drie weken de eerste termijn"],
  ["Kenmerk 2026.123.456", "Kenmerk twee nul twee zes, één twee drie, vier vijf zes"],
  ["NL91 ABNA 0417 1643 00", "N L, negen één, A B N A, nul vier één zeven, één zes vier drie, nul nul"],
];

describe("what Lettie's voice reads", () => {
  it.each(CASES)("%s", (written, spoken) => expect(speakable(written)).toBe(spoken));

  it("writes numbers as Dutch words, with spaces because the model stumbles over long ones", () => {
    expect([1, 21, 22, 33, 80, 101, 1000, 2027, 12500, 1000000].map(numberWords)).toEqual([
      "één", "een en twintig", "twee en twintig", "drie en dertig", "tachtig", "honderd een", "duizend",
      "tweeduizend zeven en twintig", "twaalfduizend vijfhonderd", "één miljoen",
    ]);
  });

  it("never lets a digit through, because the model misreads them", () => {
    const odd = "Z-2027/00123 G4S 5G 12a 24/7 1/3 3x bit.ly/3xYz9 F20270112 1.2.3 7-daagse 65+ 2,4 GHz 3²";
    expect(speakable(odd)).not.toMatch(/\d/);
    for (let i = 0; i < 3000; i++) {
      const s = `${i} ${i}.${i * 7} ${i},${i % 100} ${i}-${i * 3} a${i} € ${i * 13},${i % 10}`;
      expect(speakable(s)).not.toMatch(/\d/);
    }
  });

  it("cuts an answer into short pieces without losing words", () => {
    const answer = `Betaal dit. ${"Dit is een lange zin, met veel woorden erin ".repeat(12)}.\n• Bel de gemeente\n• Of ga langs`;
    const parts = speechParts(answer);
    expect(parts.every((p) => p.length <= 240)).toBe(true);
    expect(parts.join(" ").match(/woorden/g)).toHaveLength(12);
    expect(parts.at(-1)).toContain("Of ga langs.");
    expect(speechParts(" \n•\n")).toEqual([]);
  });

  it("reads the verdict, the answer and the follow-ups, but not the draft letter", () => {
    const heard = spokenParts({
      kind: "scam_check",
      verdict: "scam_signs",
      reply: "Niet op reageren.",
      thread: [{ role: "draft", text: "Geachte heer" }, { role: "lettie", text: "Bel uw bank." }],
    } as Parameters<typeof spokenParts>[0]).join(" ");
    expect(heard).toBe("Tekenen van oplichting gevonden. Niet op reageren. Bel uw bank.");
  });

  it("makes a playable WAV at half the rate", () => {
    const b = wav(halve(new Float32Array(2000).fill(0.5)), 22050);
    expect(b.toString("latin1", 0, 4)).toBe("RIFF");
    expect(b.length).toBe(44 + 2000);
    expect(b.readInt16LE(44 + 1000)).toBeCloseTo(16384, -2);
  });
});
