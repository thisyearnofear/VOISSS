"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

const faqs = [
  {
    question: "How does voice licensing work?",
    answer: "A contributor license purchase executes VoiceLicenseMarket on Base and creates verifiable marketplace state. VOISSS also publishes machine-readable manifests and generation receipts so buyers can inspect rights status, payment evidence, audio hashes, and limitations. These artifacts do not by themselves prove a blanket commercial license."
  },
  {
    question: "Is the voice recording secure?",
    answer: "Voice artifacts can carry provenance and receipt evidence, but blockchain state is not proof of legal ownership or consent by itself. VOISSS labels provider terms, claimed contributor rights, and unverified inventory distinctly so buyers can review the confidence level."
  },
  {
    question: "What are x402 payments?",
    answer: "x402 is a payment protocol for AI agents that supports automated USDC payment for metered generation. Payment evidence is embedded in the generation receipt."
  },
  {
    question: "How much can I earn as a contributor?",
    answer: "When a contributor license is purchased through VoiceLicenseMarket, the contributor receives 70% of that license purchase and the protocol receives 30%. Per-use generation payment is separate and is not automatically a contributor royalty."
  }
];

const CompatibleChevronDown = ChevronDown as React.ComponentType<{ className?: string }>;

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="py-24 max-w-3xl mx-auto px-4">
      <h2 className="text-3xl font-bold text-white text-center mb-12">
        Frequently Asked Questions
      </h2>
      
      <div className="space-y-4">
        {faqs.map((faq, index) => (
          <div 
            key={index}
            className="border border-[#2A2A2A] rounded-2xl overflow-hidden bg-[#0F0F0F] transition-all hover:border-gray-700"
          >
            <button
              onClick={() => setOpenIndex(openIndex === index ? null : index)}
              className="w-full flex items-center justify-between p-6 text-left"
            >
              <span className="text-lg font-semibold text-white">{faq.question}</span>
              <CompatibleChevronDown 
                className={`w-5 h-5 text-gray-400 transition-transform duration-300 ${
                  openIndex === index ? "rotate-180" : ""
                }`} 
              />
            </button>
            
            <div 
              className={`overflow-hidden transition-all duration-300 ease-in-out ${
                openIndex === index ? "max-h-96 opacity-100" : "max-h-0 opacity-0"
              }`}
            >
              <div className="p-6 pt-0 text-gray-400 leading-relaxed border-t border-[#2A2A2A]/50">
                {faq.answer}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
