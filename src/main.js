function handle({event, data}) {
  if (event === 'recent') {
    return {target: 'notes', text: (data.journal || []).map(entry => entry.text).join('\\n') || 'No entries yet'}
  }
}
