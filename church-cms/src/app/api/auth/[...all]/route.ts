function twiggaAuthResponse() {
  return Response.json(
    {
      error: {
        code: 'not_found',
        message: 'Use /api/v1/auth for sign-in.',
      },
    },
    { status: 404 },
  );
}

export async function GET() {
  return twiggaAuthResponse();
}

export async function POST() {
  return twiggaAuthResponse();
}
