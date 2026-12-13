import React from 'react';

export function TermsOfServiceContent() {
  return (
    <div className="space-y-6 text-[#A5AEA7] text-xs sm:text-sm leading-relaxed">
      <div className="space-y-1">
        <span className="text-[11px] font-bold tracking-wider uppercase text-[#7CEB7E]">
          LEGAL
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Terms of Service
        </h1>
        <p className="text-xs text-[#6E7870]">Last updated: April 3, 2025</p>
      </div>

      <p className="text-[#C5CEC8]">
        By using SWIFT, you agree to the following Terms of Service. These terms govern your use of our platform, escrow services, and Discord server.
      </p>

      {/* Section 1 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            1
          </span>
          User Responsibility
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>Users are solely responsible for:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Providing accurate transaction details.</li>
            <li>Carefully reviewing all terms and confirmations.</li>
            <li>Ensuring correct wallet addresses are submitted.</li>
            <li>Confirming delivery of goods or services.</li>
            <li>Verifying the legitimacy of their counterparty.</li>
            <li>Confirming balances before processing.</li>
            <li>
              Ensuring that all details, such as account usernames, keys, cryptocurrencies, amounts, types, and terms are fully agreed upon in the deal&apos;s details before proceeding.
            </li>
          </ul>
          <p className="pt-1 text-[#8C968E]">
            SWIFT is not responsible for losses caused by user negligence, scam attempts, or user&apos;s failure to verify details.
          </p>
        </div>
      </div>

      {/* Section 2 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            2
          </span>
          Service Scope
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>
            We facilitate digital transactions via our middleman bot and automated escrow system.
          </p>
          <p>We cannot recover or reverse crypto transactions once sent.</p>
          <p>
            SWIFT provides escrow services for digital items and currency trades. This includes, but is not limited to:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Digital item trades and accounts</li>
            <li>In-game items and skins</li>
            <li>P2P crypto transactions</li>
            <li>Currency exchange</li>
          </ul>
          <p className="pt-1 text-[#8C968E]">
            SWIFT will never hold fiat funds, or act as a financial institution.
          </p>
        </div>
      </div>

      {/* Section 3 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            3
          </span>
          Transaction Accuracy
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>
            Users must ensure the crypto transfer amount, fee selection, and cryptocurrency network are accurate before proceeding:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>
              Users must ensure that their cryptocurrency address and network details match before sending funds
            </li>
            <li>Multiple transactions to a single invoice must equal the exact invoiced total</li>
            <li>Confirm the exact transaction ID before confirming payment</li>
            <li>
              Under no circumstances will SWIFT be liable for funds sent to wrong, incorrect, or scam addresses.
            </li>
          </ul>
        </div>
      </div>

      {/* Section 4 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            4
          </span>
          Fees and Fee Bypassing
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>
            Attempting to bypass commissions by splitting transactions, manipulating amounts, or conducting off-platform deals is strictly prohibited.
          </p>
          <p>This includes, but is not limited to:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Splitting transactions to pay lower fees</li>
            <li>Conducting transactions off the platform to avoid fees</li>
            <li>A 10x penalty fee for bypassed transactions</li>
            <li>Immediate account suspension or ban</li>
            <li>Forfeiture of all pending transactions</li>
          </ul>
          <p className="pt-1 text-[#8C968E]">
            Our platform fee is 0.5% flat across all deals. Service fees are non-refundable once escrow has commenced.
          </p>
        </div>
      </div>

      {/* Section 5 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            5
          </span>
          Escrow Guarantee
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>
            Funds are safely held in escrow by the automated escrow system.
          </p>
          <p>
            Funds are only released once both parties confirm completion, or a dispute is resolved by staff.
          </p>
          <p>
            We do not guarantee the condition or delivery of items outside of what is agreed upon in the deal details.
          </p>
          <p className="text-[#8C968E]">
            SWIFT does not guarantee the value, utility, or quality of traded items beyond holding funds until completion.
          </p>
        </div>
      </div>

      {/* Section 6 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            6
          </span>
          Dispute Resolution
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>If either party raises a dispute:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Funds will remain frozen in escrow until staff / dispute handlers review the case</li>
            <li>Both parties must provide necessary evidence within 24 hours</li>
            <li>
              Dispute staff may:
              <ul className="list-circle pl-5 mt-1 space-y-1 text-[#8C968E]">
                <li>Request additional information</li>
                <li>Release funds to either party based on evidence</li>
                <li>Determine a split settlement</li>
                <li>Refund to the buyer</li>
                <li>Close the transaction</li>
              </ul>
            </li>
          </ul>
          <p className="pt-1 text-[#8C968E]">
            Dispute decisions by SWIFT staff are final and non-negotiable. We reserve the right to ban users who attempt fraudulent claims or chargebacks.
          </p>
        </div>
      </div>

      {/* Section 7 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            7
          </span>
          Deal Activity Requirements
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>Deals must remain active until completion. If a deal is:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Inactive for more than 48 hours without update from either party</li>
            <li>Left unfunded for more than 24 hours</li>
          </ul>
          <p>SWIFT reserves the right to:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Cancel unfunded deals</li>
            <li>Release funds to the appropriate party based on available proof</li>
            <li>Refund funds to the buyer if no proof is provided</li>
          </ul>
          <p className="pt-1 text-[#8C968E]">
            Failure to respond during an active dispute within 24 hours may result in an automatic unfavorable resolution.
          </p>
        </div>
      </div>

      {/* Section 8 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            8
          </span>
          Warranties
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>We provide our service &ldquo;as-is&rdquo;.</p>
          <p>We do not guarantee that the service will be uninterrupted or error-free.</p>
          <p>SWIFT is not responsible for:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Loss caused by blockchain network delays, congestion, or forks</li>
            <li>Technical failures outside our reasonable control</li>
            <li>Unauthorized access resulting from poor user security practices</li>
            <li>Fluctuations in cryptocurrency prices during escrow</li>
          </ul>
        </div>
      </div>

      {/* Section 9 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            9
          </span>
          Limitation of Liability
        </h2>
        <div className="space-y-2 text-xs sm:text-[13px] text-[#A5AEA7]">
          <p>To the maximum extent permitted by law, SWIFT shall not be liable for:</p>
          <ul className="list-disc pl-5 space-y-1.5 marker:text-[#7CEB7E]">
            <li>Any indirect, incidental, special, or consequential damages</li>
            <li>Loss of profits, revenue, data, or digital assets</li>
            <li>Issues caused by third-party blockchain networks</li>
            <li>User errors, scam counterparties, or fraudulent claims</li>
            <li>Service interruptions or maintenance downtime</li>
          </ul>
          <p className="pt-1 text-[#8C968E]">
            Our total liability is strictly limited to the platform fee paid for the specific deal in question.
          </p>
        </div>
      </div>

      {/* Section 10 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            10
          </span>
          Modifications
        </h2>
        <p className="text-xs sm:text-[13px] text-[#A5AEA7]">
          We reserve the right to update these Terms of Service at any time. Continued use of our platform constitutes acceptance of any changes. We recommend reviewing these terms regularly.
        </p>
      </div>

      {/* Section 11 */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <span className="w-5 h-5 rounded-md bg-[#7CEB7E]/15 border border-[#7CEB7E]/40 text-[#7CEB7E] flex items-center justify-center text-xs font-mono">
            11
          </span>
          Contact
        </h2>
        <p className="text-xs sm:text-[13px] text-[#A5AEA7]">
          For questions regarding these Terms, please contact support through the website support system, our Discord server, or email us.
        </p>
      </div>
    </div>
  );
}

export function PrivacyPolicyContent() {
  return (
    <div className="space-y-6 text-[#A5AEA7] text-xs sm:text-sm leading-relaxed">
      <div className="space-y-1">
        <span className="text-[11px] font-bold tracking-wider uppercase text-[#7CEB7E]">
          LEGAL
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Privacy Policy
        </h1>
        <p className="text-xs text-[#6E7870]">Last updated: April 3, 2025</p>
      </div>

      <p className="text-[#C5CEC8]">
        SWIFT is designed to facilitate secure cryptocurrency transactions. We only collect the information necessary to provide the platform and protect users.
      </p>

      {/* What We Collect */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-4">
        <h2 className="text-sm sm:text-base font-bold text-white">
          What We Collect
        </h2>
        
        <div className="space-y-2">
          <h3 className="text-xs sm:text-sm font-semibold text-white">Account Information</h3>
          <p className="text-xs sm:text-[13px]">When you create an account, we collect:</p>
          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
            <li>Username</li>
            <li>Email address</li>
            <li>Password (securely hashed; never stored in plain text)</li>
            <li>Profile image / avatar (if provided)</li>
          </ul>
          <p className="text-xs sm:text-[13px] pt-1">Additional security data may also be collected:</p>
          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
            <li>Two-Factor Authentication (OTP) verification records</li>
            <li>Session tokens and authentication states for automated deal room coordination</li>
          </ul>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#181E19]">
          <h3 className="text-xs sm:text-sm font-semibold text-white">Deal &amp; Transaction Data</h3>
          <p className="text-xs sm:text-[13px]">When using the platform, we collect:</p>
          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
            <li>Deal details (cryptocurrency, amount, category, deal terms, counterparties)</li>
            <li>Role confirmation records (Sender / Receiver)</li>
            <li>
              Blockchain deposit and transaction identifiers:
              <ul className="list-circle pl-5 mt-1 space-y-1 text-[#8C968E]">
                <li>Transaction hashes (TXIDs)</li>
                <li>Public wallet addresses used for deposits/payouts</li>
                <li>Deposit confirmations and status</li>
              </ul>
            </li>
            <li>Deal room messages and chat logs (strictly between deal participants)</li>
            <li>Fee selection preferences (Sender, Receiver, or Split)</li>
            <li>Dispute records, explanations, and evidence submitted</li>
            <li>Payout requests and destination addresses</li>
          </ul>
        </div>
      </div>

      {/* How We Use Your Data */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          How We Use Your Data
        </h2>
        <p className="text-xs sm:text-[13px]">We use information to:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
          <li>Facilitate automated crypto escrow deals</li>
          <li>Authenticate and manage user accounts</li>
          <li>Detect and prevent fraud, scams, and abuse</li>
          <li>Investigate and resolve disputes fairly</li>
          <li>Process wallet payouts and on-chain verifications</li>
          <li>Improve platform security and performance</li>
          <li>Send deal updates, notifications, and verification codes</li>
          <li>Comply with legal requirements</li>
        </ul>
        <p className="pt-1 text-[#7CEB7E] font-medium text-xs sm:text-[13px]">
          We never sell or rent your data.
        </p>
      </div>

      {/* Deal Logs & History */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Deal Logs &amp; History
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
          <li>Deal records and chat messages are securely stored so users and staff can review past transactions or resolve disputes.</li>
          <li>Completed and cancelled deals remain accessible in transaction history.</li>
          <li>Unsettled or disputed deals retain logs until fully resolved.</li>
        </ul>
      </div>

      {/* Security */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Security
        </h2>
        <p className="text-xs sm:text-[13px]">We implement industry-standard security including:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
          <li>End-to-end data encryption in transit (HTTPS / SSL / TLS)</li>
          <li>Encrypted database storage</li>
          <li>Secure hashing for passwords</li>
          <li>Session-based authentication controls</li>
          <li>Automated verification checks against double-spend or duplicate TXIDs</li>
        </ul>
        <p className="pt-1 text-[#8C968E] text-xs">
          While we use top-tier security standards, no method of electronic transmission is 100% secure.
        </p>
      </div>

      {/* Cookies */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Cookies
        </h2>
        <p className="text-xs sm:text-[13px]">We use essential cookies to:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
          <li>Maintain session state</li>
          <li>Provide basic system counters</li>
          <li>Authenticate users across requests</li>
        </ul>
        <p className="pt-1 text-[#8C968E] text-xs">
          We do not use cookies for advertising or tracking.
        </p>
      </div>

      {/* Data Retention */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Data Retention
        </h2>
        <p className="text-xs sm:text-[13px]">We retain data as long as needed to:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
          <li>Maintain your account and deal logs</li>
          <li>Prevent repeat fraudulent behavior</li>
          <li>Meet security obligations</li>
          <li>Resolve disputes</li>
        </ul>
      </div>

      {/* Third-Party Services */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Third-Party Services
        </h2>
        <p className="text-xs sm:text-[13px]">We may integrate with third-party services including:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-[13px] marker:text-[#7CEB7E]">
          <li>Blockchain node providers / explorers</li>
          <li>Authentication infrastructure (Firebase)</li>
          <li>Cloud hosting services</li>
        </ul>
        <p className="pt-1 text-[#8C968E] text-xs">
          These services handle data according to their own privacy policies.
        </p>
      </div>

      {/* Changes */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Changes
        </h2>
        <p className="text-xs sm:text-[13px] text-[#A5AEA7]">
          We may update this Privacy Policy from time to time. Continued use of SWIFT constitutes acceptance of updates.
        </p>
      </div>

      {/* Contact */}
      <div className="rounded-xl border border-[#181E19] bg-[#0E120F] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-white">
          Contact
        </h2>
        <p className="text-xs sm:text-[13px] text-[#A5AEA7]">
          For questions about this Privacy Policy, please contact support through SWIFT support or Discord.
        </p>
      </div>
    </div>
  );
}
