# When does Buy Now, Pay Later make money?

**[Open the dashboard](https://davidelatorre004.github.io/bnpl-profitability/)**

An interactive version of my bachelor's thesis, *Profitability Analysis of the "Buy Now Pay Later" Model* (Davide La Torre, University of Rome Tor Vergata, 2025/2026).

A Buy Now, Pay Later lender pays the merchant up front, keeps a fee of a few percent, and collects interest-free instalments from the customer. The site lets you change the assumptions and see when that stops being profitable.

## What it shows

With the thesis's base case (four €100 instalments two weeks apart, 3% merchant fee, 2.5% interest rate):

| Customers | Paid on time | Missed, then recovered | Profit per loan | Fee needed |
|---|---|---|---|---|
| Reliable | 90% | 80% | €5.78 | 1.556% |
| Unreliable | 80% | 70% | −€8.53 | 5.134% |

- **Repayment matters more than interest rates.** With reliable customers, the loan stays profitable up to a rate of about 19%. With unreliable customers it loses money at any positive rate.
- **The result depends on what a default means.** The thesis lets a customer miss one instalment for good and still pay the next. If a default ends the loan instead, the base case turns from a €5.78 profit into a €5.86 loss.

## What you can do

- Change the fee, interest rate, repayment behaviour and contract terms.
- See which combinations of repayment behaviour turn profit into loss.
- Swap one assumption at a time, including a link between interest rates and repayment that the thesis describes but does not model.
- Compare the formula with simulated loan portfolios.

## Differences from the thesis

The break-even fees in Figures 3 to 6 match exactly. The break-even rates in Figures 7 and 8 do not:

| | Printed | Recomputed |
|---|---|---|
| Figure 7, 3% fee | 9.94% | 19.02% |
| Figure 8, 4% fee | 16.62% | 32.20% |

The printed rates are reproduced if late payments arrive 379 days late instead of the stated 14, which is one extra year of discounting. This site uses 14 days. The thesis's conclusions still hold. The site explains two smaller differences in the formulas.

## Limits

Profit is before operating costs. Customers default independently of one another, so the simulation understates the risk of a recession that hits many at once. The strength of the link between rates and repayment is illustrative, not estimated from data. This is an academic model, not investment advice.

## Running it

There is nothing to install or build: open `index.html` in a browser. Open `tests.html` to check the model against the figures in the thesis.

| File | Contents |
|---|---|
| `js/model.js` | The model and the simulation |
| `js/charts.js` | The charts |
| `js/app.js` | Controls and page updates |
| `tests.html` | Model tests |

## Author

Davide La Torre, Master's in Finance student at Nova School of Business and Economics. [LinkedIn](https://www.linkedin.com/in/davide-la-torre-3162693a3)
