import { Link } from 'react-router';

export function NotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="mb-2 text-3xl font-extrabold">Off the board</h1>
      <p className="mb-6 text-stone-600">That page doesn't exist.</p>
      <Link to="/" className="rounded-lg bg-stone-800 px-4 py-2 font-semibold text-white">
        Back to all variants
      </Link>
    </div>
  );
}
