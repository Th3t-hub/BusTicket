const { Client } = require('@elastic/elasticsearch');

const ES_URL = process.env.ELASTICSEARCH_URL || 'http://localhost:9200';
const INDEX = 'expresses';

let client = null;
let esAvailable = false;

async function initElasticsearch() {
  try {
    client = new Client({ node: ES_URL });
    const exists = await client.indices.exists({ index: INDEX });
    if (!exists) {
      await client.indices.create({
        index: INDEX,
        body: {
          mappings: {
            properties: {
              id: { type: 'keyword' },
              owner_id: { type: 'integer' },
              bus_id: { type: 'keyword' },
              origin: { type: 'text' },
              destination: { type: 'text' },
              place: { type: 'text' },
              travel_date: { type: 'date' },
              leaving_time: { type: 'keyword' },
              total_seats: { type: 'integer' },
              price_per_seat: { type: 'float' },
              status: { type: 'keyword' },
            },
          },
        },
      });
      console.log('Elasticsearch index created');
    }
    esAvailable = true;
    console.log('Elasticsearch connected');
  } catch (err) {
    console.warn('Elasticsearch unavailable, falling back to PostgreSQL search:', err.message);
    esAvailable = false;
  }
}

async function indexExpress(express) {
  if (!esAvailable || !client) return;
  try {
    await client.index({
      index: INDEX,
      id: express.id,
      body: {
        id: express.id,
        owner_id: express.owner_id,
        bus_id: express.bus_id,
        origin: express.origin,
        destination: express.destination,
        place: `${express.origin} to ${express.destination}`,
        travel_date: express.travel_date,
        leaving_time: express.leaving_time,
        total_seats: express.total_seats,
        price_per_seat: parseFloat(express.price_per_seat),
        status: express.status,
      },
      refresh: true,
    });
  } catch (err) {
    console.error('ES index error:', err.message);
  }
}

async function deleteFromIndex(id) {
  if (!esAvailable || !client) return;
  try {
    await client.delete({ index: INDEX, id });
  } catch (err) {
    if (err.meta?.statusCode !== 404) {
      console.error('ES delete error:', err.message);
    }
  }
}


async function searchExpresses({ origin, destination, date, leaving_time }) {
  if (esAvailable && client) {
    try {
      const must = [{ term: { status: 'active' } }];
      if (origin) must.push({ match: { origin: { query: origin, fuzziness: 'AUTO' } } });
      if (destination) must.push({ match: { destination: { query: destination, fuzziness: 'AUTO' } } });
      if (date) must.push({ term: { travel_date: date } });
      if (leaving_time) must.push({ term: { leaving_time: leaving_time } });

      const result = await client.search({
        index: INDEX,
        body: { query: { bool: { must } }, size: 50 },
      });
      return result.hits.hits.map((h) => h._source);
    } catch (err) {
      console.error('ES search error, falling back:', err.message);
    }
  }
  return null;
}

module.exports = { initElasticsearch, indexExpress, deleteFromIndex, searchExpresses };
