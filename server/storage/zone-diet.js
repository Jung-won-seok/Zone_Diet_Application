const { ApiError } = require('../index');
const database = require('../db/pool');
const store = require('../db/store');

async function createZoneDietContext(request) {
  const pool = database.getPool();
  const context = await store.createPostgresContext(pool, request);
  return {
    ...context,
    mediaStorage: {
      async write(id, photo) {
        await pool.query('INSERT INTO leben.meal_photo_bytes (media_id, photo) VALUES ($1, $2)', [id, photo]);
      },
      async read(id) {
        const result = await pool.query('SELECT photo FROM leben.meal_photo_bytes WHERE media_id = $1', [id]);
        if (!result.rowCount) throw new ApiError(404, '사진을 찾을 수 없습니다.');
        return result.rows[0].photo;
      },
      async remove(id) {
        await pool.query('DELETE FROM leben.meal_photo_bytes WHERE media_id = $1', [id]);
      },
    },
  };
}

module.exports = { createZoneDietContext };
