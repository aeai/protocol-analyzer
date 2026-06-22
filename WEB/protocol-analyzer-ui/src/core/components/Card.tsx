export function Card({
  title = "",
  children,
  className = "",
  bodyClassName = "",
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="card-header">
          <div className="card-title">{title}</div>
        </div>
      )}
      <div className={`card-body ${bodyClassName}`}>{children}</div>
    </section>
  );
}
