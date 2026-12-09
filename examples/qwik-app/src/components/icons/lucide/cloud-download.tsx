import { component$, type QwikIntrinsicElements } from "@builder.io/qwik";

const LucideCloudDownloadIcon = component$(
  (props: QwikIntrinsicElements["svg"]) => {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" {...props}>
        <path
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M12 21v-8m-7 3.748A7 7 0 1 1 15.71 9h1.79a4.5 4.5 0 0 1 1.5 8.742M9 18l3 3l3-3"
        />
      </svg>
    );
  },
);

export default LucideCloudDownloadIcon;
