import type { Lesson } from "@/core/quiz";

export const lessons: readonly Lesson[] = [
  {
    title: "What is Bitcoin?",
    questions: [
      { text: "Who created Bitcoin?", options: ["A central bank", "Elon Musk", "Satoshi Nakamoto", "Vitalik Buterin"], answer: 2, why: "Bitcoin was released in 2009 by Satoshi Nakamoto, a pseudonym. Their real identity is still unknown." },
      { text: "In which year was the first Bitcoin block mined?", options: ["2005", "2009", "2013", "2017"], answer: 1, why: "The genesis block was mined in January 2009." },
      { text: "What is the maximum number of bitcoin that will ever exist?", options: ["21 million", "100 million", "1 billion", "There is no limit"], answer: 0, why: "Bitcoin’s supply is capped at 21 million coins by its code. No one can print more." },
    ],
  },
  {
    title: "Sats and units",
    questions: [
      { text: "How many satoshis (sats) make up 1 bitcoin?", options: ["1,000", "1,000,000", "100,000,000", "21,000,000"], answer: 2, why: "One bitcoin is 100,000,000 sats, so you can own a small piece of a bitcoin." },
      { text: "What is the smallest unit of bitcoin called?", options: ["A bit", "A satoshi", "A block", "A token"], answer: 1, why: "One satoshi is 0.00000001 BTC, named after Bitcoin’s creator." },
      { text: "If 1 BTC = 330,000,000 UGX, about how many sats does 33,000 UGX buy (before fees)?", options: ["1,000 sats", "10,000 sats", "100,000 sats", "1,000,000 sats"], answer: 1, why: "33,000 ÷ 330,000,000 = 0.0001 BTC, which is 10,000 sats." },
    ],
  },
  {
    title: "Staying safe",
    questions: [
      { text: "Someone saying they’re from support asks for your seed phrase to “fix” your order. What do you do?", options: ["Share it if they look official", "Never share it with anyone", "Share only half of the words", "Send it by SMS instead"], answer: 1, why: "Your seed phrase controls your funds. Anyone who has it can take your bitcoin. MOTC will never ask for it." },
      { text: "Can a confirmed Bitcoin transaction be reversed?", options: ["Yes, within 24 hours", "Yes, if you call support", "No, it is final", "Yes, through your bank"], answer: 2, why: "Confirmed Bitcoin transactions cannot be undone. That’s why checking the address matters so much." },
      { text: "What does “not your keys, not your coins” mean?", options: ["Keys are only for hardware wallets", "Whoever holds the private keys controls the bitcoin", "You need a key to open the app", "Coins expire without keys"], answer: 1, why: "If someone else holds your private keys, they – not you – control those funds." },
    ],
  },
  {
    title: "How Bitcoin works",
    questions: [
      { text: "What do Bitcoin miners do?", options: ["Print new banknotes", "Add transactions to blocks and secure the network", "Set the price of bitcoin", "Store people’s passwords"], answer: 1, why: "Miners use computing power to add new blocks of transactions, earning new bitcoin plus fees for securing the network." },
      { text: "On average, how often is a new Bitcoin block added?", options: ["Every second", "About every 10 minutes", "Every hour", "Once a day"], answer: 1, why: "The network adjusts mining difficulty so a new block is found roughly every 10 minutes." },
      { text: "What is the Bitcoin blockchain?", options: ["A public record of all Bitcoin transactions", "A private bank database", "A type of wallet app", "A mining machine"], answer: 0, why: "The blockchain is a shared public ledger that anyone can check, linking every block to the one before it." },
    ],
  },
  {
    title: "Lightning",
    questions: [
      { text: "What is the Lightning Network?", options: ["A new cryptocurrency", "A layer for fast, low-fee Bitcoin payments", "A Bitcoin mining machine", "A mobile money network"], answer: 1, why: "Lightning is built on top of Bitcoin and lets you send payments almost instantly with tiny fees." },
      { text: "What is Lightning best suited for?", options: ["Fast, small everyday payments", "Storing your seed phrase", "Mining new bitcoin", "Printing receipts"], answer: 0, why: "Lightning shines for quick, small payments like buying airtime or a snack." },
      { text: "Which of these looks like a Lightning address?", options: ["you@wallet.com", "0770 123 456", "www.wallet.com", "Your PIN"], answer: 0, why: "A Lightning address looks like an email address and lets people send you sats over Lightning." },
    ],
  },
];

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;
