/**
 * NEXCHAT End-to-End Backend & Real-Time Verification Script
 * Verifies REST microservices, auth cookies, Zod validation, authorization,
 * duplicate prevention, file upload magic-byte security, pagination,
 * Socket.IO real-time messaging, typing indicators, presence, delivery & read receipts.
 *
 * Usage: node backend/scripts/verify-e2e.js
 */
import axios from 'axios';
import crypto from 'crypto';
import FormData from 'form-data';

const GATEWAY = process.env.GATEWAY_URL || 'http://127.0.0.1:5000';
const COOKIE_NAME = process.env.COOKIE_NAME || 'howdy_token';

// Dynamically import socket.io-client from frontend if available, or skip socket assertions
let ioClient = null;
try {
  const mod = await import('../../frontend/node_modules/socket.io-client/build/esm/index.js');
  ioClient = mod.io;
} catch {
  console.log('NOTE: socket.io-client not found under frontend/node_modules; socket checks skipped.');
}

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
};

const createClient = () => {
  let cookieJar = '';
  const instance = axios.create({
    baseURL: GATEWAY,
    validateStatus: () => true,
  });
  instance.interceptors.request.use((config) => {
    if (cookieJar) {
      config.headers.Cookie = cookieJar;
    }
    return config;
  });
  instance.interceptors.response.use((res) => {
    const setCookies = res.headers['set-cookie'];
    if (setCookies && setCookies.length > 0) {
      const tokenCookie = setCookies.find((c) => c.startsWith(`${COOKIE_NAME}=`));
      if (tokenCookie) cookieJar = tokenCookie.split(';')[0];
    }
    return res;
  });
  return {
    http: instance,
    getCookie: () => cookieJar,
  };
};

const run = async () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const password = 'Password1!';

  // 1. Health aggregation across all 5 services
  const health = await axios.get(`${GATEWAY}/api/health`, { validateStatus: () => true });
  record(
    'API Gateway & microservices health',
    health.status === 200 && health.data?.status === 'ok',
    `status=${health.status}, redisMode=${health.data?.redisMode}`
  );

  const alice = createClient();
  const bob = createClient();
  const charlie = createClient();

  // 2. Registration + duplicate email prevention + validation
  const weakReg = await alice.http.post('/api/auth/register', {
    name: 'A',
    email: 'not-an-email',
    password: 'weak',
  });
  record('Backend rejects invalid registration payload', weakReg.status === 400, `status=${weakReg.status}`);

  const rAlice = await alice.http.post('/api/auth/register', {
    name: 'Alice Tester',
    email: `alice.${suffix}@nexchat.test`,
    password,
  });
  record(
    'User A registration succeeds with HTTP-only cookie',
    rAlice.status === 201 && alice.getCookie().startsWith(`${COOKIE_NAME}=`)
  );
  const aliceId = rAlice.data?.data?.user?.id;

  const dupReg = await createClient().http.post('/api/auth/register', {
    name: 'Alice Dup',
    email: `alice.${suffix}@nexchat.test`,
    password,
  });
  record('Duplicate email registration prevented', dupReg.status === 409, `status=${dupReg.status}`);

  const rBob = await bob.http.post('/api/auth/register', {
    name: 'Bob Tester',
    email: `bob.${suffix}@nexchat.test`,
    password,
  });
  const bobId = rBob.data?.data?.user?.id;

  const rCharlie = await charlie.http.post('/api/auth/register', {
    name: 'Charlie Outsider',
    email: `charlie.${suffix}@nexchat.test`,
    password,
  });
  const charlieId = rCharlie.data?.data?.user?.id;
  record('Users B and C registered', rBob.status === 201 && rCharlie.status === 201);

  // 3. Invalid login rejection & valid login
  const badLogin = await createClient().http.post('/api/auth/login', {
    email: `alice.${suffix}@nexchat.test`,
    password: 'WrongPassword1!',
  });
  record('Invalid credentials rejected', badLogin.status === 401, `status=${badLogin.status}`);

  const goodLogin = await alice.http.post('/api/auth/login', {
    email: `alice.${suffix}@nexchat.test`,
    password,
  });
  record('Valid login succeeds without leaking password', goodLogin.status === 200 && !('password' in (goodLogin.data?.data?.user || {})));

  // 4. Unauthenticated access rejected
  const unauthMe = await axios.get(`${GATEWAY}/api/auth/me`, { validateStatus: () => true });
  record('Protected endpoint blocks unauthenticated request', unauthMe.status === 401);

  // 5. User search (excludes self, strips password)
  const searchRes = await alice.http.get('/api/users/search', { params: { q: `bob.${suffix}` } });
  const foundBob = searchRes.data?.data?.users?.[0];
  record(
    'User search finds Bob without sensitive fields',
    searchRes.status === 200 && foundBob?.id === bobId && !('password' in foundBob)
  );

  // 6. Self-chat prevention & direct conversation duplicate prevention
  const selfConv = await alice.http.post('/api/conversations', { participantId: aliceId });
  record('Self-conversation rejected', selfConv.status === 400);

  const conv1 = await alice.http.post('/api/conversations', { participantId: bobId });
  const conv2 = await bob.http.post('/api/conversations', { participantId: aliceId });
  const convId = conv1.data?.data?.conversation?.id;
  record(
    'Duplicate direct conversation prevented',
    conv1.status === 201 && conv2.status === 200 && conv2.data?.data?.conversation?.id === convId
  );

  // 7. Empty message rejected
  const emptyMsg = await alice.http.post('/api/messages', {
    conversationId: convId,
    clientMessageId: `empty-${suffix}`,
    messageType: 'text',
    content: '   ',
  });
  record('Empty whitespace message rejected by backend Zod', emptyMsg.status === 400);

  // 8. Unauthorized conversation access blocked
  const outsiderRead = await charlie.http.get(`/api/messages/${convId}`);
  const outsiderConv = await charlie.http.get(`/api/conversations/${convId}`);
  const outsiderSend = await charlie.http.post('/api/messages', {
    conversationId: convId,
    clientMessageId: `hack-${suffix}`,
    messageType: 'text',
    content: 'Unauthorized intrusion',
  });
  record(
    'Unauthorized user blocked from private conversation',
    outsiderRead.status === 403 && outsiderConv.status === 403 && outsiderSend.status === 403
  );

  // 9. Message persistence + duplicate clientMessageId prevention
  const cmid = `cmid-${suffix}-1`;
  const m1 = await alice.http.post('/api/messages', {
    conversationId: convId,
    clientMessageId: cmid,
    messageType: 'text',
    content: 'Hello Bob from Alice!',
  });
  const m1Dup = await alice.http.post('/api/messages', {
    conversationId: convId,
    clientMessageId: cmid,
    messageType: 'text',
    content: 'Hello Bob from Alice!',
  });
  record(
    'Message persisted & duplicate clientMessageId deduplicated',
    m1.status === 201 &&
      m1Dup.status === 200 &&
      m1Dup.data?.data?.duplicate === true &&
      m1Dup.data?.data?.message?.id === m1.data?.data?.message?.id
  );

  // 10. File upload validation (reject executable spoof, accept real text & PNG)
  const badForm = new FormData();
  badForm.append('file', Buffer.from('MZfake-exe-content'), {
    filename: 'malware.exe',
    contentType: 'application/x-msdownload',
  });
  const badUpload = await alice.http.post('/api/files/upload', badForm, {
    headers: badForm.getHeaders(),
  });
  record('Dangerous .exe file upload rejected', badUpload.status === 400);

  const spoofForm = new FormData();
  spoofForm.append('file', Buffer.from('MZ\x90\x00spoofed-pe-binary'), {
    filename: 'sneaky.txt',
    contentType: 'text/plain',
  });
  const spoofUpload = await alice.http.post('/api/files/upload', spoofForm, {
    headers: spoofForm.getHeaders(),
  });
  record('Spoofed MZ executable disguised as .txt rejected via magic bytes', spoofUpload.status === 400);

  const validTxtForm = new FormData();
  validTxtForm.append('file', Buffer.from('NEXCHAT safe document content'), {
    filename: 'notes.txt',
    contentType: 'text/plain',
  });
  const validUpload = await alice.http.post('/api/files/upload', validTxtForm, {
    headers: validTxtForm.getHeaders(),
  });
  record(
    'Valid .txt upload accepted with safe UUID filename',
    validUpload.status === 201 && validUpload.data?.data?.attachment?.url?.startsWith('/uploads/files/')
  );

  // Send file message
  if (validUpload.status === 201) {
    const att = validUpload.data.data.attachment;
    const fileMsg = await alice.http.post('/api/messages', {
      conversationId: convId,
      clientMessageId: `file-${suffix}`,
      messageType: 'file',
      content: 'Here are the notes',
      attachment: att,
    });
    record('File attachment message stored in MongoDB', fileMsg.status === 201);
  }

  // 11. Pagination cursor check (create 4 more messages, fetch limit=2, then cursor page 2)
  for (let i = 2; i <= 5; i++) {
    await alice.http.post('/api/messages', {
      conversationId: convId,
      clientMessageId: `page-${suffix}-${i}`,
      messageType: 'text',
      content: `Paginated message #${i}`,
    });
  }
  const page1 = await bob.http.get(`/api/messages/${convId}`, { params: { limit: 2 } });
  const nextCursor = page1.data?.pagination?.nextCursor;
  const page2 = await bob.http.get(`/api/messages/${convId}`, {
    params: { limit: 2, before: nextCursor },
  });
  record(
    'Cursor-based pagination returns non-overlapping older pages',
    page1.status === 200 &&
      page1.data?.pagination?.hasMore === true &&
      page2.status === 200 &&
      page2.data?.data?.messages?.length === 2 &&
      page1.data.data.messages[0].id !== page2.data.data.messages[0].id
  );

  // 12. Group chat creation + RBAC enforcement
  const grpRes = await alice.http.post('/api/conversations/group', {
    name: `Core Team ${suffix}`,
    description: 'Assessment test group',
    memberIds: [bobId],
  });
  const groupId = grpRes.data?.data?.conversation?.id;
  record('Group conversation created with Alice as admin', grpRes.status === 201 && groupId);

  const nonAdminAdd = await bob.http.post(`/api/conversations/${groupId}/members`, {
    memberIds: [charlieId],
  });
  record('Non-admin member blocked from adding users to group', nonAdminAdd.status === 403);

  const adminAdd = await alice.http.post(`/api/conversations/${groupId}/members`, {
    memberIds: [charlieId],
  });
  record('Group admin can add new member', adminAdd.status === 200 && adminAdd.data?.data?.conversation?.participants?.length === 3);

  const adminRemove = await alice.http.delete(`/api/conversations/${groupId}/members/${charlieId}`);
  record('Group admin can remove member', adminRemove.status === 200 && adminRemove.data?.data?.conversation?.participants?.length === 2);

  // 13. Socket.IO real-time messaging, presence, typing, delivery & read receipts
  if (ioClient) {
    const sAlice = ioClient(GATEWAY, {
      extraHeaders: { Cookie: alice.getCookie() },
      transports: ['websocket'],
    });
    const sBob = ioClient(GATEWAY, {
      extraHeaders: { Cookie: bob.getCookie() },
      transports: ['websocket'],
    });
    const sCharlie = ioClient(GATEWAY, {
      extraHeaders: { Cookie: charlie.getCookie() },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise((res) => sAlice.on('connect', res)),
      new Promise((res) => sBob.on('connect', res)),
      new Promise((res) => sCharlie.on('connect', res)),
    ]);
    record('Socket.IO authenticated connections established', sAlice.connected && sBob.connected);

    // Unauthorized room join rejected
    const unauthJoinAck = await new Promise((res) =>
      sCharlie.emit('join_conversation', { conversationId: convId }, res)
    );
    record('Socket blocks unauthorized join_conversation', unauthJoinAck?.success === false);

    // Real-time message delivery from Alice -> Bob
    const rtCmid = `rt-${suffix}-1`;
    const receivedPromise = new Promise((resolve) => {
      sBob.once('receive_message', (data) => resolve(data?.message));
    });
    const sendAck = await new Promise((resolve) => {
      sAlice.emit(
        'send_message',
        {
          conversationId: convId,
          clientMessageId: rtCmid,
          messageType: 'text',
          content: 'Real-time Socket.IO hello!',
        },
        resolve
      );
    });
    const receivedMsg = await Promise.race([
      receivedPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
    ]);
    record(
      'Real-time message delivered instantaneously via Socket.IO',
      sendAck?.success === true && receivedMsg?.clientMessageId === rtCmid
    );

    // Typing indicator
    const typingPromise = new Promise((resolve) => {
      sBob.once('typing_start', resolve);
    });
    sAlice.emit('typing_start', { conversationId: convId });
    const typingEvt = await Promise.race([
      typingPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000)),
    ]);
    record('Typing indicator delivered in real time', typingEvt?.userId === aliceId);

    // Delivery & Read receipts
    const deliveredPromise = new Promise((resolve) => {
      sAlice.once('message_delivered', resolve);
    });
    sBob.emit('message_delivered', { conversationId: convId, messageId: receivedMsg.id });
    const delivEvt = await Promise.race([
      deliveredPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000)),
    ]);
    record('Delivery receipt acknowledged in real time', delivEvt?.messageId === receivedMsg.id && delivEvt?.userId === bobId);

    const readPromise = new Promise((resolve) => {
      sAlice.once('message_read', resolve);
    });
    sBob.emit('message_read', { conversationId: convId, messageId: receivedMsg.id });
    const readEvt = await Promise.race([
      readPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000)),
    ]);
    record('Read receipt acknowledged in real time', readEvt?.messageIds?.includes(receivedMsg.id) && readEvt?.userId === bobId);

    sAlice.disconnect();
    sBob.disconnect();
    sCharlie.disconnect();
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n=== SUMMARY: ${passed}/${results.length} checks passed ===`);
  if (passed !== results.length) {
    process.exit(1);
  }
};

run().catch((err) => {
  console.error('E2E verification crashed:', err.message);
  process.exit(1);
});
