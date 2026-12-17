import { decode } from './decode.mjs'

self.onmessage = async ({ data: { file, frame } }) => {
  try {
    const { spec, pixels } = await decode(file, frame)
    self.postMessage({ spec, pixels }, [pixels.buffer])
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
