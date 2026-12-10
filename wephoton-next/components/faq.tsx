import { ChevronDown } from "lucide-react";
import JsonLd from "@/components/json-ld";
import { faqs } from "@/lib/faq";
import { buildFaqPageJsonLd } from "@/lib/structured-data";

export default function Faq() {
  return (
    <section aria-labelledby="faq-heading">
      <JsonLd data={buildFaqPageJsonLd(faqs)} />
      <h2 id="faq-heading" className="font-display text-2xl font-bold sm:text-3xl">
        Frequently asked questions
      </h2>
      <p className="mt-3 text-sm text-platinum">
        App, software, and website development · answered before you ask.
      </p>

      <div className="mt-8 space-y-3">
        {faqs.map((faq) => (
          <details
            key={faq.q}
            className="group rounded-2xl border border-white/10 bg-white/[0.03] md:backdrop-blur-md transition-colors open:border-amber/40"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 font-display font-semibold text-white [&::-webkit-details-marker]:hidden">
              {faq.q}
              <ChevronDown
                className="size-5 shrink-0 text-amber transition-transform duration-300 group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="px-6 pb-6 text-sm leading-relaxed text-platinum">{faq.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
