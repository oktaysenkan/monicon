import { component$, type QwikIntrinsicElements } from "@builder.io/qwik";

const LucideBadgeCheckIcon = component$(
  (props: QwikIntrinsicElements["svg"]) => {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" {...props}>
        <g
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
        >
          <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77a4 4 0 0 1 6.74 0a4 4 0 0 1 4.78 4.78a4 4 0 0 1 0 6.74a4 4 0 0 1-4.77 4.78a4 4 0 0 1-6.75 0a4 4 0 0 1-4.78-4.77a4 4 0 0 1 0-6.76" />
          <path d="m16 9l-5.5 5.5L8 12" />
        </g>
      </svg>
    );
  },
);

export default LucideBadgeCheckIcon;
