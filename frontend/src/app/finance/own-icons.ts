/** Drawn for Purseloop in the filled style of Ionicons, which has neither. */
const svg = (content: string) =>
  `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512' class='ionicon'>${content}</svg>`;

export const CIGARETTE = svg(
  `<path d='M56 320h72v88H56a24 24 0 0 1-24-24v-40a24 24 0 0 1 24-24M160 320h208v88H160zM400 320h40v88h-40z'/>` +
    `<path d='M420 272v-24c0-36-24-56-56-56h-24c-32 0-52-20-52-48v-40M480 272v-32c0-56-36-96-88-96h-16c-16 0-24-10-24-24v-16' fill='none' stroke='currentColor' stroke-linecap='round' stroke-width='32'/>`,
);

/** A pram, because a face is hard to recognise at this size. */
export const BABY = svg(
  `<path d='M240 64v160H64C64 136 143 64 240 64M64 256h352c0 72-60 128-136 128h-80C124 384 64 328 64 256'/>` +
    `<circle cx='160' cy='432' r='40'/><circle cx='328' cy='432' r='40'/>` +
    `<path d='M400 256v-56c0-31 25-56 56-56h16' fill='none' stroke='currentColor' stroke-linecap='round' stroke-width='32'/>`,
);
