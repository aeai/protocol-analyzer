import type { ComponentChildren } from "preact";

type CardProps = {
  title?: string;
  headerRight?: ComponentChildren;
  children?: ComponentChildren;
  className?: string;
  bodyClassName?: string;
};

export function Card({
  title = "",
  headerRight = null,
  children,
  className = "",
  bodyClassName = "",
}: CardProps) {
  return (
    <section className={`card ${className}`}>
      {(title || headerRight) && (
        <div className="card-header">
          <div className="card-title">{title}</div>
          {headerRight && <div className="card-header-actions">{headerRight}</div>}
        </div>
      )}
      <div className={`card-body ${bodyClassName}`}>{children}</div>
    </section>
  );
}
