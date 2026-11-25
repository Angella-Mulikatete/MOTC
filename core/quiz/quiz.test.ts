import { describe, expect, it } from "vitest";
import {
  emptyProgress,
  lessonStatus,
  levelFor,
  maxLessonXp,
  newSession,
  recordRun,
  sessionReducer,
  summarize,
  xpForCorrect,
  type Lesson,
} from "./index";

const lesson: Lesson = {
  title: "Test",
  questions: [
    { text: "Q1", options: ["a", "b", "c", "d"], answer: 2, why: "" },
    { text: "Q2", options: ["a", "b", "c", "d"], answer: 0, why: "" },
    { text: "Q3", options: ["a", "b", "c", "d"], answer: 1, why: "" },
  ],
};

const play = (picks: number[]) =>
  picks.reduce((s, option, i) => {
    const answered = sessionReducer(lesson, s, { type: "pick", option });
    return i < picks.length - 1 ? sessionReducer(lesson, answered, { type: "next" }) : answered;
  }, newSession());

describe("scoring", () => {
  it("adds a streak bonus", () => {
    expect([1, 2, 3].map(xpForCorrect)).toEqual([100, 125, 150]);
    expect(maxLessonXp(3)).toBe(375);
  });

  it.each([
    [0, "Curious Pleb"],
    [1, "Curious Pleb"],
    [2, "Sat Stacker"],
    [4, "Hodler"],
    [5, "Satoshi Scholar"],
  ] as const)("%i lessons → %s", (n, name) => expect(levelFor(n)).toBe(name));
});

describe("session", () => {
  it("scores a perfect run", () => {
    const s = play([2, 0, 1]);
    expect(s).toMatchObject({ correct: 3, xp: 375, streak: 3, log: [true, true, true] });
  });

  it("resets the streak on a wrong answer", () => {
    const s = play([2, 3, 1]);
    expect(s).toMatchObject({ correct: 2, xp: 200, streak: 1, log: [true, false, true] });
  });

  it("ignores a second pick and a next before answering", () => {
    const s0 = newSession();
    expect(sessionReducer(lesson, s0, { type: "next" })).toBe(s0);
    const s1 = sessionReducer(lesson, s0, { type: "pick", option: 0 });
    expect(sessionReducer(lesson, s1, { type: "pick", option: 2 })).toBe(s1);
  });

  it("50/50 hides two wrong answers once per lesson, and hidden options can't be picked", () => {
    const s1 = sessionReducer(lesson, newSession(), { type: "fifty", random: () => 0.3 });
    expect(s1.hidden).toHaveLength(2);
    expect(s1.hidden).not.toContain(2);
    expect(sessionReducer(lesson, s1, { type: "fifty" })).toBe(s1);
    expect(sessionReducer(lesson, s1, { type: "pick", option: s1.hidden[0] })).toBe(s1);
    const s2 = sessionReducer(lesson, sessionReducer(lesson, s1, { type: "pick", option: 2 }), { type: "next" });
    expect(s2.hidden).toEqual([]);
    expect(s2.fiftyUsed).toBe(true);
  });
});

describe("progress", () => {
  it("unlocks lessons in order and keeps the best result", () => {
    let p = emptyProgress(5);
    expect([0, 1].map((i) => lessonStatus(p, i))).toEqual(["current", "locked"]);
    p = recordRun(p, 0, 3, 375);
    p = recordRun(p, 0, 1, 100);
    expect(p.bestStars[0]).toBe(3);
    expect(p.bestXp[0]).toBe(375);
    expect([0, 1, 2].map((i) => lessonStatus(p, i))).toEqual(["done", "current", "locked"]);
  });

  it("counts a zero-star run as completed", () => {
    const p = recordRun(emptyProgress(5), 0, 0, 0);
    expect(summarize(p)).toMatchObject({ lessonsDone: 1, stars: 0, xp: 0, level: "Curious Pleb", finished: false });
  });
});
