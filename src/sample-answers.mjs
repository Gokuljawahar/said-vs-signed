// What she says in each sample's script (samples/ANSWER-KEY.md), already confirmed.
const c = (x) => ({ ...x, confirmed: true });
export const SAID = {
  1: { years: c({ once: true }), premium: c({ amount: 50000, every: "once" }), withdraw: c({ afterYears: 5 }), guarantee: c({ claim: "full" }), cover: c({ amount: 600000 }) },
  2: { years: c({ years: 5 }), premium: c({ amount: 40000, every: 12 }), withdraw: c({ afterYears: 10 }), guarantee: c({ claim: "full" }), cover: c({ amount: 450000 }) },
  3: { years: c({ years: 10 }), premium: c({ amount: 75000, every: 12 }), withdraw: c({ afterYears: 15 }), guarantee: c({ claim: "full" }), cover: c({ amount: 800000 }) },
};
