// Loaded exclusively by the test runner. Real sockets are never needed by unit tests.
import net from 'node:net'
globalThis.fetch=async()=>{throw Error('Network disabled in tests')}
net.Socket.prototype.connect=function(){throw Error('Network disabled in tests')}
