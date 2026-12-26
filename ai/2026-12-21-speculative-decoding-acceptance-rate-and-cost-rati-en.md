---
title: "Speculative Decoding: Acceptance Rate and Cost Ratio"
lang: en
slug: 2026-12-21-speculative-decoding-acceptance-rate-and-cost-rati-en
published: 2026-12-21
html_url: https://yaohehe.github.io/2026-12-21-speculative-decoding-acceptance-rate-and-cost-rati-en.html
kind: technical
tags: [speculative decoding, LLM inference, performance]
has_affiliate_links: false
---

A large language model generates one token at a time, running the whole model for every character. That serial loop is the root of slow decoding. Speculative decoding attacks it directly: a cheap small model guesses γ candidate tokens, then the large model verifies them all in one forward pass. Verifying a short run costs about the same as generating a single token—that is the empirical premise of both original papers—so if the small model guesses well, one forward pass emits several tokens.

The trouble is that "guesses well" usually gets waved through with a single number, the acceptance rate α. How does α actually convert into speedup? Is a larger γ always better? And what exactly makes the "output distribution is unchanged" promise true? Official docs and second-hand tutorials often contradict each other on these three questions, or state conclusions without derivations.

I derived the acceptance-rate math from scratch in pure Python on my own machine, then cross-checked it with 100,000 to 400,000 Monte Carlo samples: the closed form and the step-by-step recursion agree to 1.78e-15, and the expected-output error across three sample sets is under 0.005. This article covers only what you can recompute yourself; I did not run a real large model, so every speedup here is a model projection given α and cost ratio c, not a measured figure on any specific hardware.

*A six-step check for speculative decoding · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## What the acceptance rate actually counts

Let me fix the notation, since every result below depends on it. Let α be the probability that one small-model guess is accepted (assumed identical and independent across positions), and let γ be the maximum number of tokens guessed per round.

Here is what happens in one round. Verification proceeds from candidate one onward; the probability of the first rejection at position k (k starting at zero) is α to the k times (1−α). The k accepted tokens count as output, plus the corrected token the large model emits at the rejection position, giving k+1 tokens. If all γ are accepted, one extra bonus token is emitted, giving γ+1.

Written as an expectation, this is the sum over k of α^k(1−α)(k+1), plus α^γ(γ+1). I coded both the step-by-step recursion and the closed form, swept α from 0.1 to 0.95 and γ from 1 to 14, and the maximum difference was 1.7763568394002505e-15—pure floating-point noise.

The closed form collapses to a clean geometric series:

```
E[output] = sum(k=0..gamma) alpha^k = (1 - alpha^(gamma+1)) / (1 - alpha)
```

That is the first ceiling on acceptance rate. As γ goes to infinity, E converges to 1/(1−α): 2.5 tokens at α=0.6, 10 at α=0.9. In other words α sets the height of the ceiling; γ only decides how fast you climb toward it.

## Expected output grows with gamma, then hugs the ceiling

Listing expected output by γ makes it clear how fast the marginal gain from adding γ decays. The table below is six α values by seven γ values from my run (units: average output tokens per round).

| α \ γ | 1 | 2 | 3 | 5 | 10 | ceiling |
|---|---|---|---|---|---|---|
| 0.5 | 1.5 | 1.75 | 1.875 | 1.96875 | 1.999023 | 2.0 |
| 0.6 | 1.6 | 1.96 | 2.176 | 2.38336 | 2.49093 | 2.5 |
| 0.7 | 1.7 | 2.19 | 2.533 | 2.94117 | 3.267422 | 3.333 |
| 0.8 | 1.8 | 2.44 | 2.952 | 3.68928 | 4.570503 | 5.0 |
| 0.9 | 1.9 | 2.71 | 3.439 | 4.68559 | 6.861894 | 10.0 |
| 0.95 | 1.95 | 2.8525 | 3.709875 | 5.298162 | 8.623998 | 20.0 |

Take the α=0.6 row: raising γ from 1 to 3 lifts output from 1.6 to 2.176 (+36%); raising it from 3 to 10 only adds 2.176 to 2.49093 (+14%). The α=0.95 row is still at 8.62 at γ=10, far from its ceiling of 20—a high acceptance rate is what justifies a large γ.

The table also corrects a common misreading: treating "acceptance rate 0.6" as "0.6 extra tokens per round." It is not. 0.6 is the probability that a single candidate is accepted; expected output is the sum of a geometric series, already 2.176 at γ=3, well above 1.6.

## Adding cost: the speedup formula

More output does not mean more speed. Running the small model for γ steps is not free, and verification is not free either. Normalize the large model's single-step cost to 1 and let the small model's single-step cost be c (smaller is cheaper); one speculative round costs γ·c + 1 (γ small-model guesses plus one large-model parallel verification). The baseline emits one token per step at cost 1. Hence:

```
speedup S(alpha, gamma, c) = E[output] / (gamma * c + 1)
```

Here c is the key variable, and the denominator most articles leave out. Both original papers stress that "the latency of parallel scoring of short continuations is comparable to that of sampling a single token"—the formula is only approximately true while that holds. If your hardware or batch size makes parallel verification more expensive, the model must be rewritten.

Sweeping c from 0.05 to 0.5 across γ=1..10, the optimal γ shifts with both α and c. Below is the best combination per setting (γ in 1..10 with the highest speedup).

| α | c | best γ | peak speedup |
|---|---|---|---|
| 0.6 | 0.05 | 4 | 1.9213 |
| 0.6 | 0.1 | 3 | 1.6738 |
| 0.6 | 0.2 | 2 | 1.4000 |
| 0.6 | 0.3 | 1 | 1.2308 |
| 0.8 | 0.05 | 8 | 3.0921 |
| 0.8 | 0.1 | 6 | 2.4696 |
| 0.8 | 0.3 | 3 | 1.5537 |
| 0.9 | 0.1 | 10 | 3.4309 |
| 0.9 | 0.3 | 5 | 1.8742 |
| 0.95 | 0.3 | 8 | 2.1750 |

## Result one: guessing more can be slower, and that region is real

This is the most counterintuitive finding. Fix α=0.6 and c=0.3: speedup is 1.2308 at γ=1, drops to 1.1453 at γ=3, and falls to 0.6227 at γ=10—slower than not using speculative decoding at all. The curve peaks at γ=1 and declines from there.

The reason is in the denominator. Each extra γ compresses the numerator's gain by another power of 0.6, while the denominator honestly adds 0.3 of cost. When the small model is not cheap enough (large c) or the acceptance rate is not high enough (small α), the extra tokens do not pay for the extra verification.

Contrast α=0.8, c=0.05: the peak moves to γ=8 at 3.0921, and only starts falling at γ=9 (3.0780). So there is no universal answer to "how large should γ be"—it depends on the product of α and c for your particular small/large model pair.

## Result two: as c approaches 1, speedup must fall below 1

Look at the boundary. Fix α=0.6 and γ=3: speedup is 2.176 at c=0 (the small model is free), 1.6738 at c=0.1, 0.8704 at c=0.5, and 0.544 at c=1.

c=1 means the small model costs the same as the large one, and speculative decoding is then necessarily slower—you run several expensive guesses plus an extra verification. That gives a hard criterion: if the candidate model saves no step cost relative to the target (distillation too weak, or batching already amortized the large model's step), speculative decoding should not be enabled, mathematically.

## Result three: alpha matters far more than gamma

Fix c=0.1, sweep α from 0.3 to 0.99, and take the best γ in 1..8 for each: α=0.3 peaks at only 1.1818 (γ=1), α=0.6 at 1.6738 (γ=3), α=0.8 at 2.4696 (γ=6), α=0.9 at 3.4032 (γ=8), and α=0.99 at 4.8046 (γ=8).

From 0.3 to 0.99, α grows 3.3 times and peak speedup grows from 1.18 to 4.80 (4.07 times). γ also climbs from 1 to 8—a higher acceptance rate both raises the ceiling and makes "guess more" worthwhile. The engineering priority is therefore to make the small model resemble the large one (same-domain distillation, shared vocabulary), not to argue over γ=4 versus γ=5.

## Result four: losslessness comes from residual resampling, not acceptance

This is the single most important idea in the article. Many explanations credit the acceptance check for losslessness: keep it if right, reject it if wrong. But that step alone is not lossless.

I compared two implementations in a script. Let p be the target distribution and q the draft distribution. The correct algorithm draws a token from q, accepts it with probability min(1, p(x)/q(x)); on rejection it does not redraw from q, but from the normalized positive part of the residual (p−q). For three different p/q pairs, each run 400,000 times, the maximum absolute error between the output distribution and the target was 0.0009, 0.00075 and 0.00037—all far below 0.01. Measured acceptance rates were 0.79995, 0.70001 and 0.59994, matching the theoretical sum of min(p,q) = 0.8/0.7/0.6 to four decimal places.

The control group—the naive approach of redrawing from q after rejection—had a maximum error of 0.1304. The distribution was visibly rewritten, yet the program neither errored nor warned.

The conclusion is clear: the credit belongs to residual compensation. It adds rejected samples back in the shape of p−q, which is what makes the overall output exactly p. That is why both papers emphasize modified rejection sampling—Chen et al. write in the abstract that it "preserves the distribution of the target model within hardware numerics", while Leviathan et al. promise decoding "without changing the distribution".

## Result five: Monte Carlo matches the closed form to within 0.005, so the formula is safe

A closed-form derivation is easy to get wrong on the branch where all guesses are accepted and a bonus token is emitted. I verified it independently with Monte Carlo: each trial simulates one round, checks acceptance position by position, emits γ+1 if all are accepted and k+1 at the first rejection otherwise, averaged over 100,000 runs.

| α, γ | sampled E | closed-form E | abs error |
|---|---|---|---|
| 0.6, 3 | 2.18098 | 2.176 | 0.00498 |
| 0.8, 4 | 3.36061 | 3.3616 | 0.00099 |
| 0.9, 5 | 4.68864 | 4.68559 | 0.00305 |

All three errors are under 0.005, and the sampled values oscillate around the closed form (first high, then one high and one low) with no systematic bias. The expected-output table above is safe to use for estimation without worrying about the bonus-token branch being wrong.

## Result six: acceptance rate is a calibratable knob in vLLM

Back to engineering. In vLLM's speculative-decoding docs, num_speculative_tokens is γ, and the methods under speculative_config (ngram, EAGLE, MTP, DFlash and others) decide where candidates come from. The docs also list synthetic_acceptance_rates—a per-position list of acceptance rates, each in [0,1] and non-increasing, whose length must equal num_speculative_tokens—for synthetic rejection sampling in reproduction experiments.

That "non-increasing" constraint departs from the independent-and-identical assumption in this article: in a real model, later candidates are more likely to be rejected, so acceptance naturally declines. vLLM lets you calibrate per position rather than feeding one fixed α. If you estimate α yourself, the right method is to measure it position by position before feeding it in.

For the actual gain of each method, the official docs state plainly that it "depends on your model family, traffic pattern, hardware, and sampling settings", and point to spec_decode_offline.py and the benchmark guide so you can retest in your own environment. In other words, the docs do not offer a universal speedup number either—claims of "2x out of the box" lack preconditions.

## Troubleshooting: two errors I actually hit while deriving this

**Error one: ZeroDivisionError: float division by zero**

Reproduction: plug α=1.0 straight into the closed form (1 - alpha^(gamma+1)) / (1 - alpha). I had no special case for α=1 and it threw immediately. The denominator 1−α is zero, while the correct value at α=1 is γ+1 (all accepted, γ tokens plus the bonus). Fix: use the closed form only for α<1, return γ+1 separately at α=1; when writing estimator code, clamp the upper bound so a sampled α cannot land exactly on 1.

**Error two: naive resampling silently rewrites the distribution, error 0.1304**

Reproduction: redraw from q after rejection instead of from the positive part of (p−q). The program finishes normally with no exception, but the output distribution deviates from p by up to 0.1304. Such errors are invisible to test frameworks because "plausible tokens were still generated." Fix: when implementing rejection sampling, construct and normalize the residual distribution explicitly; then run tens of thousands of samples over a small vocabulary with known p/q and assert the output frequency is within 0.01 of p—make it a regression test.

## Should you turn it on: three decision lines

First, look at the cost ratio c. If the candidate model saves little step cost over the target, do not enable it—c≥1 is negative return, mathematically.

Second, look at the acceptance rate α. Estimate per-position acceptance from in-domain samples; do not use the numbers from a paper. Below α=0.5, even an optimally tuned γ yields a peak speedup around 1.5.

Third, look at a scan of γ, not a default. Compute speedup for γ=1..10 with the formula here, plot the curve, and find the peak. High α with low c justifies a large γ; low α with high c makes γ=1 optimal.

To go deeper into why KV cache needs paging on the memory side, read [measured paged KV cache in vLLM 0.3.1](https://yaohehe.github.io/2026-10-13-vllm-031-kv-cache-paged-blocks-measured-4-errors-en.html); acceptance rate and HTTP cache hit rate both carry the word "rate" but one is about sampling-distribution identity and the other about response-header lifetime—do not conflate them, see [eight silent defaults in HTTP caching](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html); for a different kind of "hit", why a dictionary cache key silently reuses entries, see [six silent hits in python lru_cache keys](https://yaohehe.github.io/2026-12-19-python-lru_cache-cache-keys-six-hits-you-did-not-e-en.html).

## FAQ

**Q: With α=0.6 and γ=3, how many tokens come out in one round?**

A: An expected 2.176, not 1.8 and not 0.6. It is the geometric series 1+0.6+0.36+0.216, or (1−0.6^4)/(1−0.6) in closed form. Note that this is an expectation: a single round emits an integer between 1 and 4.

**Q: Does lossless mean the output token sequence is identical?**

A: No—it means the output distribution is identical. Modified rejection sampling guarantees sampling from the target model's distribution, but the specific token sequence can differ from a run without speculative decoding. Same distribution does not mean identical samples.

**Q: The papers say 2–3x, but I computed 1.2x—is that a contradiction?**

A: No. Leviathan et al. report 2–3x on T5-XXL and Chen et al. report 2–2.5x on Chinchilla 70B; those are results for specific model and hardware combinations. The 1.2x here corresponds to the conservative α=0.6, c=0.3 setting; at α=0.9, c=0.1 the model gives 3.43x. Different parameters, different conclusions.

**Q: Is γ=10 always better than γ=3?**

A: Not at all. At α=0.6, c=0.3, γ=10 gives 0.6227 speedup, about half of γ=1's 1.2308. γ must be set by scanning for the peak given α and c.

**Q: Why can't I just redraw from the small model after a rejection?**

A: Because the small model's distribution q differs from the target p; redrawing from q pulls samples back toward q, so the accumulated output drifts from p. This article measured that naive approach at 0.1304 error, with no error raised. The correct fix is to redraw from the positive part of (p−q).

## Wrap-up

Speedup from speculative decoding is not an out-of-the-box fixed multiple; it is a function of α, γ and c. α sets the ceiling 1/(1−α), γ decides how fast you approach it—but keep adding γ after you have hugged the ceiling and you are just stuffing cost into the denominator. Losslessness does not come from the acceptance check; it comes from residual resampling after rejection. Skip that step and the program runs fine while the distribution has already changed. Get these three things right, then decide whether your workload should enable it.

Every number in this article was derived in pure Python and verified with Monte Carlo on my machine; no large-model API was called and no timing was done on a real inference engine. The speedups here are model projections, not hardware measurements. The correspondence between formulas and papers is cited in the text; please retest with vLLM's official benchmark script on your own model and hardware before making capacity decisions.
