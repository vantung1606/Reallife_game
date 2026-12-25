using System.Net;
using System.Net.Mail;
using Realm.Api.Common;

namespace Realm.Api.Auth;

public interface IEmailSender { Task SendAsync(string to, string subject, string body, CancellationToken ct); }

/// <summary>Development without a mail server: each message becomes a text file.</summary>
public sealed class FileEmailSender(Settings settings) : IEmailSender
{
    public Task SendAsync(string to, string subject, string body, CancellationToken ct)
    {
        Directory.CreateDirectory(settings.MailDirectory!);
        return File.WriteAllTextAsync(Path.Combine(settings.MailDirectory!, $"{DateTime.UtcNow:yyyyMMdd-HHmmss}-{Guid.NewGuid():N}.txt"), $"To: {to}\nSubject: {subject}\n\n{body}\n", ct);
    }
}

public sealed class SmtpEmailSender(Settings settings) : IEmailSender
{
    public async Task SendAsync(string to, string subject, string body, CancellationToken ct)
    {
        using var client = new SmtpClient(settings.SmtpHost, settings.SmtpPort)
        {
            EnableSsl = settings.SmtpTls,
            Credentials = settings.SmtpUser is { Length: > 0 } user ? new NetworkCredential(user, settings.SmtpPassword) : null
        };
        using var message = new MailMessage(settings.MailFrom, to, subject, body);
        await client.SendMailAsync(message, ct);
    }
}
