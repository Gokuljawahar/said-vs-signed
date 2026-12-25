// Short answers to the follow-up questions, as she might really say them.
import test from "node:test";
import assert from "node:assert/strict";
import { hear } from "../../src/speech.mjs";
import { answer, listen, newConversation, next } from "../../src/conversation.mjs";

for (const [about, text, want] of [
  // "No guarantee" must never be heard as a guarantee
  ["guarantee", "Guarantee இல்லன்னு சொன்னாங்க.", { claim: "none" }],
  ["guarantee", "கேரண்டியில்லன்னு சொன்னாரு.", { claim: "none" }],
  ["guarantee", "உத்தரவாதம் கிடையாதுன்னு சொன்னாங்க.", { claim: "none" }],
  ["guarantee", "They said it is guaranteed without conditions? No, not guaranteed.", { claim: "none" }],
  ["guarantee", "ஆமா, முழு தொகைக்கும் guarantee.", { claim: "full" }],
  ["guarantee", "கொஞ்சம் தான் guarantee.", { claim: "part" }],
  ["years", "10.", { years: 10 }],
  ["years", "பத்து.", { years: 10 }],
  ["years", "₹10", undefined],
  ["years", "Single payment தான்.", { once: true }],
  ["years", "ஒரே தடவை இல்லன்னு சொன்னாங்க.", { ask: true }],
  ["premium", "ஒவ்வொரு வருஷமும் ₹50,000.", { every: 12, amount: 50000 }],
  ["premium", "3 மாசத்துக்கு ஒரு முறை ₹12,000.", { every: 3, amount: 12000 }],
  ["withdraw", "5 வருஷம் முடிஞ்சதும் எடுக்கலாம்.", { afterYears: 5 }],
  ["cover", "ஞாபகம் இல்லங்க.", { forgot: true }],
  ["cover", "தெரியலங்க.", { forgot: true }],
  ["cover", "சுமாரா 6 லட்சம்.", { vague: true }],
]) test(`${about}: ${text}`, () => assert.deepEqual(hear(text, { about })[about], want));

test("ஆமாங்க and இல்லங்க answer the guarantee question", () => {
  const at = () => { const c = newConversation(); listen(c, "x"); for (let i = 0; i < 3; i++) answer(c, next(c).promise, "forgot"); return c; };
  const yes = at(); listen(yes, "ஆமாங்க, சொன்னாங்க."); assert.deepEqual(yes.said.guarantee, { claim: "full" });
  const no = at(); listen(no, "இல்லங்க."); assert.equal(no.said.guarantee, undefined);
});
