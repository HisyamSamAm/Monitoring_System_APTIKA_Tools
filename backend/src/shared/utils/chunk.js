async function runInChunks(items, size, worker) {
  const chunkSize = Math.max(1, Number.parseInt(String(size || 1), 10) || 1);
  for (let i = 0; i < items.length; i += chunkSize) {
    await Promise.all(items.slice(i, i + chunkSize).map((item, idx) => worker(item, i + idx)));
  }
}

module.exports = { runInChunks };
