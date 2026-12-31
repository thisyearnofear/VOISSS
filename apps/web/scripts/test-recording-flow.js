/**
 * Smoke test for the current wallet-signed VoiceRecords flow.
 *
 * The contributor app pins audio through authenticated `/api/ipfs/upload`,
 * then the contributor wallet signs `saveRecording` directly. There is no
 * server-spender gasless path because provenance ownership is load-bearing.
 *
 * Run with:
 *   pnpm test:recording-flow
 */

const { ethers } = require('hardhat');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function testWalletSignedRecordingFlow() {
  console.log('🧪 Testing wallet-signed VoiceRecords flow...\n');

  const contractAddress = process.env.NEXT_PUBLIC_VOICE_RECORDS_CONTRACT;
  if (!contractAddress || contractAddress === '0x0000000000000000000000000000000000000000') {
    throw new Error('NEXT_PUBLIC_VOICE_RECORDS_CONTRACT is not configured');
  }

  const VoiceRecords = await ethers.getContractFactory('VoiceRecords');
  const voiceRecords = VoiceRecords.attach(contractAddress);
  console.log('📋 Contract:', contractAddress);

  const [deployer, user1, user2] = await ethers.getSigners();
  console.log('👤 Test users:', deployer.address, user1.address, user2.address);

  const metadata = JSON.stringify({
    schema: 'voisss.contributor-recording/v1',
    source: 'contract-smoke-test',
  });

  async function saveFor(user, ipfsHash, title, isPublic) {
    const tx = await voiceRecords.connect(user).saveRecording(
      ipfsHash,
      title,
      metadata,
      isPublic,
      false, // contributor recording, not agent-authored content
      '',    // focused product does not use mission/content categories
      0      // focused product does not use per-recording x402 content pricing
    );
    const receipt = await tx.wait();
    return receipt;
  }

  console.log('\n1️⃣ Saving recordings as their owners...');
  const first = await saveFor(user1, 'QmSmokeUser1Public', 'Smoke public recording', true);
  const second = await saveFor(user1, 'QmSmokeUser1Private', 'Smoke private recording', false);
  const third = await saveFor(user2, 'QmSmokeUser2Public', 'Smoke user2 recording', true);
  console.log('   ✅ gas used:', {
    first: first.gasUsed.toString(),
    second: second.gasUsed.toString(),
    third: third.gasUsed.toString(),
  });

  console.log('\n2️⃣ Reading owner/user indexes...');
  const user1Ids = await voiceRecords.getUserRecordings(user1.address);
  const user2Ids = await voiceRecords.getUserRecordings(user2.address);
  assert(user1Ids.length >= 2, 'user1 should own at least two smoke-test recordings');
  assert(user2Ids.length >= 1, 'user2 should own at least one smoke-test recording');
  console.log('   ✅ user recording ids:', {
    user1: user1Ids.map((id) => id.toString()),
    user2: user2Ids.map((id) => id.toString()),
  });

  console.log('\n3️⃣ Reading recordings with owner authorization...');
  const latestUser1Id = user1Ids[user1Ids.length - 1];
  const privateRecording = await voiceRecords.connect(user1).getRecording(latestUser1Id);
  assert(privateRecording.owner.toLowerCase() === user1.address.toLowerCase(), 'owner mismatch');
  assert(privateRecording.metadata === metadata, 'metadata mismatch');
  assert(privateRecording.x402Price.toString() === "0", 'x402Price should remain zero in focused contributor flow');
  console.log('   ✅ owner can read private recording:', privateRecording.title);

  console.log('\n4️⃣ Checking public discovery...');
  const publicIds = await voiceRecords.getPublicRecordings();
  assert(publicIds.length >= 2, 'expected at least two public smoke-test recordings');
  console.log('   ✅ public recording count:', publicIds.length.toString());

  console.log('\n5️⃣ Checking private access control...');
  let rejected = false;
  try {
    await voiceRecords.connect(user2).getRecording(latestUser1Id);
  } catch {
    rejected = true;
  }
  assert(rejected, 'non-owner unexpectedly read a private recording');
  console.log('   ✅ non-owner cannot read private recording');

  console.log('\n🎉 Wallet-signed recording smoke test passed.');
}

testWalletSignedRecordingFlow()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Test failed:', error);
    process.exit(1);
  });
