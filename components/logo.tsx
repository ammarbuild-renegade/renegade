/**
 * The Renegade logo.
 *
 * Inlined rather than served from /public so there is no second request and no
 * flash of an unstyled header on first paint, and so the letterforms can take
 * currentColor - the lockup then inherits from whatever it sits in instead of
 * needing a second file for every background.
 *
 * The R keeps the brand crimson in every variant. It is the only coloured
 * element in the identity, and the quotation mark cut into its bowl is the
 * product's argument in one shape: the words came from somebody.
 *
 * The original SVGs are in /public/brand, kept for print, slides and anything
 * outside this app. Geometry below is generated from them - edit those, not
 * this.
 */

const BRAND = '#A82B45'

export function Logo({ className, title = 'Renegade' }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="-14 -14 720 187"
      role="img"
      aria-label={title}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="#A82B45"
        d="M0 0H64C93 0 110 16.5 110 41.4C110 61 99.2 76.8 81.2 83.3L114.3 125.5H77.6L38 78.7V125.5H0Z M39.5 67.5C46.3 63.3 51.7 57.4 54 50.5 C44.3 49.4 37.5 42.5 37.5 32.6 C37.5 21.5 46.5 13 57.5 13 C70.5 13 79 21.8 79 34.7C79 52.5 61.3 68.3 39.5 70.3Z"
      />
      <g transform="translate(114 0) scale(1)">
        <path
          fill="currentColor"
          d="M78 90H26C26.8 100.7 32.1 106 40.5 106 C46.7 106 51.2 102.8 53.8 95.5L76.8 99.2C71.5 117.6 58.3 127 39.8 127 C14.9 127 0 110 0 82C0 54.6 15.6 36 39.6 36C63.4 36 78 53.9 78 81.6Z M26 71H52C51.25 62 46 57 39 57C32.1 57 27 61.8 26 71Z"
        />
      </g>
      <g transform="translate(199 0) scale(1)">
        <path
          fill="currentColor"
          d="M0 38H24.2V49C28.6 41 36.7 36 47 36C64.5 36 74 48.5 74 67V125.5H47.4V72.2C47.4 64.4 44.2 60.4 37.4 60.4C30.8 60.4 26.6 65.7 26.6 73.5V125.5H0Z"
        />
      </g>
      <g transform="translate(279 0) scale(1)">
        <path
          fill="currentColor"
          d="M78 90H26C26.8 100.7 32.1 106 40.5 106 C46.7 106 51.2 102.8 53.8 95.5L76.8 99.2C71.5 117.6 58.3 127 39.8 127 C14.9 127 0 110 0 82C0 54.6 15.6 36 39.6 36C63.4 36 78 53.9 78 81.6Z M26 71H52C51.25 62 46 57 39 57C32.1 57 27 61.8 26 71Z"
        />
      </g>
      <g transform="translate(362 0) scale(1)">
        <path
          fill="currentColor"
          d="M79 38V121.8C79 147 64 158.9 38.3 158.9C17 158.9 3.3 147.3 1 127.8H26.6C27.6 134 32 137 39.2 137C48 137 53 132.3 53 123.6V111.5C48.7 118.5 41.6 122 32.8 122C13.6 122 0 105.5 0 79.5C0 53 13.7 36 32.6 36C42 36 49.6 40 54 48.6V38Z M26.2 79.6C26.2 90.7 31.2 98 39.7 98C48.5 98 53.1 90.8 53.1 79.6C53.1 68.4 48.5 60.4 39.7 60.4C31.2 60.4 26.2 68.4 26.2 79.6Z"
        />
      </g>
      <g transform="translate(447 0) scale(1)">
        <path
          fill="currentColor"
          d="M47 70V68C47 61 44 57.6 37.3 57.6C31.5 57.6 27.8 60.9 26.8 67L2.8 65.8C4.3 47.6 17.8 36 37.9 36C61.8 36 73.4 48 73.4 68V125.5H48.3V116C43.5 123.2 36 127 26 127C10.2 127 0 117.6 0 101.6 C0 82.4 12.7 72.9 47 70Z M47.1 87.6 C31.6 88.6 25.5 91.9 25.5 99 C25.5 103.7 28.7 106.4 34 106.4C41.3 106.4 47.1 101.2 47.1 92.1Z"
        />
      </g>
      <g transform="translate(527 0) scale(1)">
        <path
          fill="currentColor"
          d="M79.8 4.5V125.5H55.3V114 C51.1 122.5 43.6 127 34 127C14.2 127 0 109.9 0 81.8C0 53.7 14.2 36 33.3 36C42.2 36 49.1 40.4 53.8 48V4.5Z M26.4 81.6 C26.4 94.6 31.5 102.1 40.3 102.1 C49 102.1 54 94.6 54 81.6 C54 68.1 49.2 60.4 40.3 60.4C31.5 60.4 26.4 68.1 26.4 81.6Z"
        />
      </g>
      <g transform="translate(613.5 0) scale(1)">
        <path
          fill="currentColor"
          d="M78 90H26C26.8 100.7 32.1 106 40.5 106 C46.7 106 51.2 102.8 53.8 95.5L76.8 99.2C71.5 117.6 58.3 127 39.8 127 C14.9 127 0 110 0 82C0 54.6 15.6 36 39.6 36C63.4 36 78 53.9 78 81.6Z M26 71H52C51.25 62 46 57 39 57C32.1 57 27 61.8 26 71Z"
        />
      </g>
    </svg>
  )
}

/**
 * The R alone, for the favicon, a collapsed sidebar, and anywhere the wordmark
 * will not fit. Always crimson: at that size the mark does the recognising, so
 * it keeps the one colour that is ours.
 */
export function LogoMark({
  className,
  title = 'Renegade',
}: {
  className?: string
  title?: string
}) {
  return (
    <svg
      viewBox="-15.64 -10.04 145.58 145.58"
      role="img"
      aria-label={title}
      className={className}
      fill={BRAND}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="#A82B45"
        d="M0 0H64C93 0 110 16.5 110 41.4C110 61 99.2 76.8 81.2 83.3L114.3 125.5H77.6L38 78.7V125.5H0Z M39.5 67.5C46.3 63.3 51.7 57.4 54 50.5 C44.3 49.4 37.5 42.5 37.5 32.6 C37.5 21.5 46.5 13 57.5 13 C70.5 13 79 21.8 79 34.7C79 52.5 61.3 68.3 39.5 70.3Z"
      />
    </svg>
  )
}
