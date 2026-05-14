const request = require('supertest');
const app = require('../server');

describe('Auth API Test Cases', () => {

  // 1. Invalid Login
  test('POST /api/auth/login - invalid credentials', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({
        username: 'wronguser',
        password: 'wrongpass'
      });

    expect(response.statusCode).toBe(401);
  });

  // 2. Missing Fields Validation
  test('POST /api/auth/register - missing fields', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        username: '',
        email: ''
      });

    expect(response.statusCode).toBe(400);
  });

  // 3. Invalid Route
  test('GET invalid route should return 404', async () => {
    const response = await request(app)
      .get('/invalid-route');

    expect(response.statusCode).toBe(404);
  });

});