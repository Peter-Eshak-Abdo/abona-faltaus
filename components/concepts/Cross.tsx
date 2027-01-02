/** The Coptic cross: four equal arms, each ending in three points. Centred on 0,0; about 100 units across. */
export default function Cross({ size = 100, className, ...p }: { size?: number } & React.SVGProps<SVGGElement>) {
  return (
    <g transform={`scale(${size / 100})`} className={className} {...p}>
      {[0, 90, 180, 270].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <path d="M-5 -8 -9 -32H9L5 -8z" />
          <circle cx="-9" cy="-35" r="5.5" />
          <circle cx="9" cy="-35" r="5.5" />
          <circle cx="0" cy="-43" r="6.5" />
        </g>
      ))}
      <circle r="11" />
    </g>
  );
}
