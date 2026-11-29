/**
 * The credit lines of the sources a commentary's reference facts came from (Lichess's tablebase
 * and masters database, an installed game database), under the commentary. Nothing without any.
 */
export function CommentaryCredits({ credits }: { credits: readonly string[] | undefined }) {
  if (!credits?.length) return null;
  return (
    <p className="text-2xs leading-4 text-fg-subtle">
      <span className="sr-only">Sources: </span>
      {credits.join(" · ")}
    </p>
  );
}
