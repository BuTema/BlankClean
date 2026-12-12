// Windows Credential Manager or a session Secret Service on Linux.
// A locked or unavailable vault is an error. Never persist plaintext credentials.
use keyring::{Entry, Result};
pub fn set_generic_password(service: &str, name: &str, bytes: &[u8]) -> Result<()> {
    Entry::new(service, name)?.set_secret(bytes)
}
pub fn get_generic_password(service: &str, name: &str) -> Result<Vec<u8>> {
    Entry::new(service, name)?.get_secret()
}
pub fn delete_generic_password(service: &str, name: &str) -> Result<()> {
    Entry::new(service, name)?.delete_credential()
}
